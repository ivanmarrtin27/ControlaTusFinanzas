-- Plantillas: el importe se introduce al crear el movimiento, no en la plantilla.
-- Se mantiene la columna (nullable) por compatibilidad con filas/backups antiguos.

alter table public.transaction_templates
  drop constraint if exists transaction_templates_amount_positive;

alter table public.transaction_templates
  alter column amount drop not null;

alter table public.transaction_templates
  drop constraint if exists transaction_templates_amount_positive;

alter table public.transaction_templates
  add constraint transaction_templates_amount_positive
  check (amount is null or amount > 0);

comment on column public.transaction_templates.amount is
  'Legacy / opcional. El importe real se introduce al aplicar la plantilla en el movimiento.';
