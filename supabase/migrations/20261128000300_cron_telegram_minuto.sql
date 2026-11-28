-- Agendador do Telegram passa a rodar a cada minuto (downsell/upsell com atraso de poucos minutos).
select cron.unschedule('telegram-cron') where exists (select 1 from cron.job where jobname = 'telegram-cron');
select cron.schedule('telegram-cron', '* * * * *', $$
  select net.http_post(
    url := 'https://jxzogffjeedimdvcliqp.supabase.co/functions/v1/telegram/cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_cron' limit 1)),
    body := '{}'::jsonb)
$$);
