create table if not exists recommendation_impressions(
 recommendation text, dataset text, session text, item text, position integer,
 created default current_timestamp, primary key(recommendation,position));
create table if not exists policy_decisions(
 recommendation text primary key,dataset text,session text,action text,
 policy text,propensity real,score real);
create table if not exists optimisation_runs(
 id text primary key,dataset text,session text,recommendation text,budget integer,
 requested integer,status text,result text);
create view if not exists feedback_summary as
select dataset,item,count(*) events,avg(reward) mean_reaction from feedback_events group by dataset,item;
create view if not exists recommendation_performance as
select i.dataset,i.position,count(*) rendered,
 sum(exists(select 1 from feedback_events f where f.dataset=i.dataset and f.session=i.session
 and f.item=i.item and f.created>=i.created and f.reward=1)) later_likes
from recommendation_impressions i group by i.dataset,i.position;
create view if not exists catalogue_coverage as
select dataset,count(distinct item) exposed_items from recommendation_impressions group by dataset;
