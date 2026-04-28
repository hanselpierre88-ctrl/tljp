# Packaging Business Management System

Electron app untuk manajemen packaging dengan Supabase sebagai database.

## Setup

1. Clone repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Setup environment variables:
   ```bash
   cp .env.example .env
   ```
   Isi dengan Supabase credentials Anda

4. Setup Supabase table:
   ```sql
   CREATE TABLE product_packaging (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     bom TEXT NOT NULL,
     product_code TEXT NOT NULL,
     product_name TEXT NOT NULL,
     pad_code TEXT,
     unit TEXT NOT NULL,
     category TEXT NOT NULL,
     customer_name TEXT,
     price DECIMAL(12, 2) NOT NULL,
     harga_beli DECIMAL(12, 2) NOT NULL,
     updated_at TIMESTAMP DEFAULT NOW(),
     updated_by TEXT DEFAULT 'System'
   );
   ```

## Development

```bash
npm run dev
```

## Build

```bash
npm run build
npm run dist
```

## Architecture

- **Main Process**: Electron main process (src/main/)
- **Renderer**: React + Vite (src/renderer/)
- **API**: Centralized API layer (src/api/)
- **Services**: Supabase client (src/services/)
- **Styles**: Tailwind CSS (centralized in globals.css)
- **Components**: Reusable UI components (Dialog, Table, etc.)
