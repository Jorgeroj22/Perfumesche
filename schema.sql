CREATE TABLE IF NOT EXISTS products(sku TEXT,region TEXT,name TEXT,brand TEXT,cents INTEGER,presentation TEXT,image TEXT,description TEXT,notes TEXT,category TEXT,available INTEGER,popular INTEGER,PRIMARY KEY(sku,region));
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,phone TEXT UNIQUE,name TEXT,salt TEXT,hash TEXT,fails INTEGER DEFAULT 0,locked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id INTEGER,key TEXT,created INTEGER,status TEXT DEFAULT 'pendiente',total INTEGER,data TEXT,UNIQUE(user_id,key));
