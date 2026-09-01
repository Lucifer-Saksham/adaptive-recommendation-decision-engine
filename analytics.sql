-- Source relation: events(u, i, stamp, split). All training features stop at split 0.
create or replace view interactions as
select dataset_id, dataset_id || ':' || u as user_id, dataset_id || ':' || i as item_id,
 stamp as event_time, split, event_type, event_id, quantity, rating, session_id, context, reward, logged_propensity from canonical;
create or replace view users as select user_id,min(split) first_split from interactions group by user_id;
create or replace view dataset_splits as select dataset_id,split,min(event_time) starts,max(event_time) ends,count(*) n from interactions group by all;
create or replace view sessions as
with ticks as (select distinct user_id,event_time from interactions where split=0),
gaps as (select *,event_time-lag(event_time) over(partition by user_id order by event_time) as gap from ticks)
select *,sum(case when gap is null or gap>interval '30 minutes' then 1 else 0 end)
over(partition by user_id order by event_time) session_no from gaps;
create or replace view histories as
select user_id,event_time,list(distinct item_id order by item_id) basket from interactions where split=0 group by all;
create or replace view frequencies as
select user_id,item_id,count(distinct event_time) frequency,
 (select max(event_time) from interactions where split=0)-max(event_time) recency
from interactions where split=0 group by all;
create or replace view popularity as
select item_id,count(*) buyers,sum(frequency) purchases,countif(frequency>1) repeat_buyers from frequencies group by item_id;
create or replace view copurchase as
select a.item_id first_item,b.item_id second_item,count(*) baskets
from (select distinct user_id,event_time,item_id from interactions where split=0) a
join (select distinct user_id,event_time,item_id from interactions where split=0) b using(user_id,event_time)
where a.item_id<b.item_id group by all;
create or replace view cohorts as select first_split,count(*) users from users group by first_split;
create or replace view items as
select dataset_id || ':' || i item_id,mode(title order by title) title
from events cross join namespace where split=0 group by all;
create or replace view item_metadata as
select item_id,title as description,length(title) title_length from items;
