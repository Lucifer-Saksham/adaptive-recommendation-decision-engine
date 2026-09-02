"""Read aggregate reports in one DuckDB session. Pass explicit reviewed paths."""

from pathlib import Path

import duckdb


def compare(files):
    c = duckdb.connect()
    c.execute(
        "create table raw as select * from read_json_objects(?,filename=true)",
        [[str(f) for f in files]],
    )
    c.execute("""create view model_runs as select regexp_extract(filename,'([^/]+)-[0-9]+.json$',1) dataset_id,
 filename run_id, (json->>'seed')::integer seed,(json->>'seconds')::double duration_s,json from raw;
 create view model_versions as select run_id,seed,m.key model,m.value details from model_runs, lateral json_each(model_runs.json,'$.models') m;
 create view evaluation_results as select dataset_id,run_id,seed,m.key model,
 (m.value->>'Recall10')::double recall10,(m.value->>'NDCG10')::double ndcg10
 from model_runs,lateral json_each(model_runs.json,'$.test') m;
 create view comparison as select dataset_id,model,count(*) runs,avg(recall10) mean_recall,
 stddev_samp(recall10) sd_recall,avg(ndcg10) mean_ndcg from evaluation_results group by all""")
    return c


if __name__ == "__main__":
    print(
        compare(Path("frontend/public").glob("study-*.json"))
        .execute("select * from comparison order by mean_ndcg desc")
        .fetchall()
    )
