-- =====================================================================
-- SAMURAI ROLLS · Semilla de DEMOSTRACIÓN (opcional)
-- =====================================================================
-- Catálogo ficticio para ver la tienda funcionando antes de cargar el
-- menú real. Precios y platos son de ejemplo: reemplazarlos o
-- desactivarlos (is_active = false) desde el panel antes de vender.
-- No incluye imágenes: se cargan desde la Biblioteca multimedia.
-- Ejecutar en Supabase → SQL Editor, o con `supabase db reset` en local.

insert into public.categories (slug, name, description, sort_order) values
  ('rolls',          'Rolls',            'Uramaki y makis de 10 piezas.',             1),
  ('tempura',        'Rolls tempura',    'Empanizados y fritos al momento.',          2),
  ('sashimi-nigiri', 'Sashimi y nigiri', 'Cortes de pescado sin arroz o sobre arroz.', 3),
  ('combos',         'Combos',           'Surtidos para compartir.',                  4),
  ('entradas',       'Entradas',         'Para abrir el apetito.',                    5),
  ('bebidas',        'Bebidas',          'Frías y calientes.',                        6)
on conflict (slug) do nothing;

with c as (select id, slug from public.categories)
insert into public.products
  (slug, category_id, kind, name, description, ingredients, pieces, price_usd_cents, price_ves_cents, compare_usd_cents, compare_ves_cents, tags, is_available, is_featured, sort_order)
values
  ('demo-acevichado-roll', (select id from c where slug = 'rolls'), 'item', 'Acevichado roll (demo)',
   'Producto de demostración.', '{langostino empanizado,aguacate,pescado blanco,salsa acevichada}', 10, 1100, 275000, null, null, '{Popular}', true, true, 1),
  ('demo-philadelphia-roll', (select id from c where slug = 'rolls'), 'item', 'Philadelphia roll (demo)',
   'Producto de demostración.', '{salmón,queso crema,cebollín,ajonjolí}', 10, 950, 237500, null, null, '{}', true, true, 2),
  ('demo-ebi-furai-roll', (select id from c where slug = 'tempura'), 'item', 'Ebi furai roll (demo)',
   'Producto de demostración.', '{langostino tempura,queso crema,plátano maduro,panko}', 10, 1000, 250000, 1200, 300000, '{Promo}', true, true, 1),
  ('demo-sashimi-mixto', (select id from c where slug = 'sashimi-nigiri'), 'item', 'Sashimi mixto (demo)',
   'Producto de demostración.', '{salmón,atún,pescado blanco}', 12, 1600, 400000, null, null, '{}', true, false, 1),
  ('demo-combo-duo', (select id from c where slug = 'combos'), 'combo', 'Combo dúo (demo)',
   'Producto de demostración.', '{}', 24, 2200, 550000, 2600, 650000, '{Promo}', true, true, 1),
  ('demo-gyozas', (select id from c where slug = 'entradas'), 'item', 'Gyozas (demo)',
   'Producto de demostración.', '{cerdo,salsa ponzu}', 6, 600, 150000, null, null, '{}', true, false, 1),
  ('demo-te-verde', (select id from c where slug = 'bebidas'), 'item', 'Té verde frío (demo)',
   'Producto de demostración.', '{}', null, 250, 62500, null, null, '{}', true, false, 1)
on conflict (slug) do nothing;

insert into public.combo_components (combo_id, item_id, quantity)
select combo.id, item.id, 1
from public.products combo, public.products item
where combo.slug = 'demo-combo-duo' and item.slug in ('demo-acevichado-roll', 'demo-philadelphia-roll', 'demo-gyozas')
on conflict do nothing;

insert into public.promotions (slug, title, description, sort_order)
values ('demo-martes-de-tempura', 'Martes de tempura (demo)', 'Promoción de demostración.', 1)
on conflict (slug) do nothing;

insert into public.promotion_products (promotion_id, product_id)
select p.id, pr.id from public.promotions p, public.products pr
where p.slug = 'demo-martes-de-tempura' and pr.slug = 'demo-ebi-furai-roll'
on conflict do nothing;
