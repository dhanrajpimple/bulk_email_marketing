-- Supabase setup: paste this entire file into SQL Editor and click Run.
-- Creates 11 application tables in the private dispatch schema.
-- Safe to rerun; existing rows are preserved. Does not import local SQLite data.
-- Connect the Node backend with the project postgres database role.
-- Keep dispatch out of the Data API exposed schemas; no browser access is needed.
-- IDs and timestamps are supplied by the application.
BEGIN;
CREATE SCHEMA IF NOT EXISTS dispatch;
CREATE TABLE IF NOT EXISTS dispatch.campaigns (
 id TEXT PRIMARY KEY,title TEXT NOT NULL,subject TEXT NOT NULL,preheader TEXT DEFAULT '',html TEXT NOT NULL,sender TEXT NOT NULL,reply_to TEXT DEFAULT '',tracking INTEGER DEFAULT 0,status TEXT DEFAULT 'draft',created TEXT NOT NULL,scheduled_at TEXT,note TEXT DEFAULT '',utm_source TEXT DEFAULT '',utm_medium TEXT DEFAULT 'email',utm_campaign TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS dispatch.recipients (
 id TEXT PRIMARY KEY,campaign TEXT NOT NULL REFERENCES dispatch.campaigns(id) ON DELETE CASCADE,email TEXT NOT NULL,name TEXT DEFAULT '',status TEXT DEFAULT 'pending',attempts INTEGER DEFAULT 0,next_at BIGINT DEFAULT 0,message_id TEXT,error TEXT,tracking_id TEXT UNIQUE,opens INTEGER DEFAULT 0,clicks INTEGER DEFAULT 0,last_open TEXT,last_click TEXT,last_sent TEXT,delivered_at TEXT,bounced_at TEXT,complained_at TEXT,UNIQUE(campaign,email)
);
CREATE TABLE IF NOT EXISTS dispatch.links(id TEXT PRIMARY KEY,recipient TEXT REFERENCES dispatch.recipients(id) ON DELETE CASCADE,url TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dispatch.suppressions(email TEXT PRIMARY KEY,reason TEXT DEFAULT 'unsubscribe',created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dispatch.templates(id TEXT PRIMARY KEY,name TEXT NOT NULL,subject TEXT NOT NULL,preheader TEXT DEFAULT '',html TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dispatch.audiences(id TEXT PRIMARY KEY,name TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dispatch.contacts(id TEXT PRIMARY KEY,audience TEXT NOT NULL REFERENCES dispatch.audiences(id) ON DELETE CASCADE,email TEXT NOT NULL,name TEXT DEFAULT '',tags TEXT DEFAULT '',created TEXT NOT NULL,UNIQUE(audience,email));
CREATE TABLE IF NOT EXISTS dispatch.assets(id TEXT PRIMARY KEY,name TEXT NOT NULL,url TEXT NOT NULL,object_key TEXT NOT NULL,size INTEGER NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dispatch.events(id TEXT PRIMARY KEY,recipient TEXT REFERENCES dispatch.recipients(id) ON DELETE CASCADE,campaign TEXT REFERENCES dispatch.campaigns(id) ON DELETE CASCADE,type TEXT NOT NULL,url TEXT DEFAULT '',created TEXT NOT NULL,external_id TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS dispatch.settings(id TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS recipients_queue ON dispatch.recipients(campaign,status,next_at);
CREATE INDEX IF NOT EXISTS recipients_message ON dispatch.recipients(message_id);
CREATE INDEX IF NOT EXISTS events_campaign ON dispatch.events(campaign,created);
CREATE INDEX IF NOT EXISTS contacts_audience ON dispatch.contacts(audience);

CREATE TABLE IF NOT EXISTS dispatch.inbound_events(id TEXT PRIMARY KEY,payload TEXT NOT NULL,status TEXT DEFAULT 'pending',attempts INTEGER DEFAULT 0,created TEXT NOT NULL);

REVOKE ALL ON SCHEMA dispatch FROM PUBLIC;
ALTER TABLE dispatch.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.links ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.audiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch.inbound_events ENABLE ROW LEVEL SECURITY;

COMMIT;
