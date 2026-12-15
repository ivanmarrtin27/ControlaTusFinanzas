-- Atomic cascade delete for a user-owned account (optional RPC; client also cascades).
create or replace function public.delete_account_cascade(p_account_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx int;
  v_tr int;
  v_gc int;
begin
  if v_uid is null then
    raise exception 'No autenticado';
  end if;

  if not exists (
    select 1 from public.accounts a where a.id = p_account_id and a.user_id = v_uid
  ) then
    raise exception 'Cuenta no encontrada';
  end if;

  select count(*)::int into v_tx from public.transactions where account_id = p_account_id;
  select count(*)::int into v_tr from public.transfers
    where from_account_id = p_account_id or to_account_id = p_account_id;
  select count(*)::int into v_gc from public.goal_contributions where account_id = p_account_id;

  delete from public.goal_contributions where account_id = p_account_id;
  delete from public.transactions where account_id = p_account_id;
  delete from public.transfers
    where from_account_id = p_account_id or to_account_id = p_account_id;

  update public.transaction_templates
  set
    account_id = case when account_id = p_account_id then null else account_id end,
    account_splits = case
      when account_splits is null then null
      else (
        select coalesce(jsonb_agg(elem), '[]'::jsonb)
        from jsonb_array_elements(account_splits) elem
        where coalesce(elem->>'account_id', '') <> p_account_id::text
      )
    end
  where user_id = v_uid
    and (
      account_id = p_account_id
      or account_splits::text like '%' || p_account_id::text || '%'
    );

  update public.transaction_templates
  set account_splits = null
  where user_id = v_uid
    and account_splits = '[]'::jsonb;

  delete from public.accounts where id = p_account_id and user_id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'transactions', v_tx,
    'transfers', v_tr,
    'contributions', v_gc
  );
end;
$$;

revoke all on function public.delete_account_cascade(uuid) from public;
grant execute on function public.delete_account_cascade(uuid) to authenticated;

comment on function public.delete_account_cascade(uuid) is
  'Borra una cuenta propia y su historial (txs, transfers, goal_contributions) y limpia plantillas.';
