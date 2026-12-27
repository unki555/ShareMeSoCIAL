begin;
create table if not exists share_data.push_subscriptions partition of share_data.entries for values in ('push');
create table if not exists share_data.suspended_accounts partition of share_data.entries for values in ('suspended');
alter table share_data.push_subscriptions enable row level security;
alter table share_data.suspended_accounts enable row level security;
revoke all on share_data.push_subscriptions, share_data.suspended_accounts from public, anon, authenticated;
commit;
