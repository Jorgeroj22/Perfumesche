# Publicar PARFUMCHE (Cloudflare, con Node.js instalado)
1. `npx wrangler login`
2. `npx wrangler d1 create parfumche` y copia el `database_id` en wrangler.toml
3. `npx wrangler d1 execute parfumche --remote --file=schema.sql`
4. `npx wrangler deploy` (muestra la URL pública)
5. `npx wrangler secret put ADMIN_KEY` (usa una clave larga y única)
6. Entra en `TU-URL/admin.html` y sube el catálogo CSV.

## Columnas del CSV
sku, name, price (en USD), region (main = Caracas, pto = PTO, vacío = ambas), available y popular (si/no), brand, presentation, image (enlace https), description, notes, category.
Cada presentación va en una fila con su propio SKU. Importar reemplaza el catálogo completo.

## También acepta JSON
Un archivo .json con la lista de productos en el formato de tu interfaz Perfume (solo la lista, sin código TypeScript).
