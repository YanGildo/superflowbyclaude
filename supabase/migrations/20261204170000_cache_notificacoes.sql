-- Canal de notificações + cache de mídias:
-- vip_groups.can_post: o robô pode postar ali (grupo: admin; canal: admin com "publicar mensagens").
-- bot_leads.is_premium: a pessoa tem Telegram Premium (aparece no aviso de venda).
alter table public.vip_groups add column if not exists can_post boolean not null default false;
update public.vip_groups set can_post = bot_is_admin where kind = 'grupo' and not can_post;
alter table public.bot_leads add column if not exists is_premium boolean not null default false;
