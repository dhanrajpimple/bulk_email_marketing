CREATE TABLE IF NOT EXISTS campaigns (
 id TEXT PRIMARY KEY,title TEXT NOT NULL,subject TEXT NOT NULL,preheader TEXT DEFAULT '',html TEXT NOT NULL,sender TEXT NOT NULL,reply_to TEXT DEFAULT '',tracking INTEGER DEFAULT 0,status TEXT DEFAULT 'draft',created TEXT NOT NULL,scheduled_at TEXT,note TEXT DEFAULT '',utm_source TEXT DEFAULT '',utm_medium TEXT DEFAULT 'email',utm_campaign TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS recipients (
 id TEXT PRIMARY KEY,campaign TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,email TEXT NOT NULL,name TEXT DEFAULT '',status TEXT DEFAULT 'pending',attempts INTEGER DEFAULT 0,next_at BIGINT DEFAULT 0,message_id TEXT,error TEXT,tracking_id TEXT UNIQUE,opens INTEGER DEFAULT 0,clicks INTEGER DEFAULT 0,last_open TEXT,last_click TEXT,last_sent TEXT,delivered_at TEXT,bounced_at TEXT,complained_at TEXT,UNIQUE(campaign,email)
);
CREATE TABLE IF NOT EXISTS links(id TEXT PRIMARY KEY,recipient TEXT REFERENCES recipients(id) ON DELETE CASCADE,url TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS suppressions(email TEXT PRIMARY KEY,reason TEXT DEFAULT 'unsubscribe',created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS templates(id TEXT PRIMARY KEY,name TEXT NOT NULL,subject TEXT NOT NULL,preheader TEXT DEFAULT '',html TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audiences(id TEXT PRIMARY KEY,name TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,audience TEXT NOT NULL REFERENCES audiences(id) ON DELETE CASCADE,email TEXT NOT NULL,name TEXT DEFAULT '',tags TEXT DEFAULT '',created TEXT NOT NULL,UNIQUE(audience,email));
CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,name TEXT NOT NULL,url TEXT NOT NULL,object_key TEXT NOT NULL,size INTEGER NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,recipient TEXT REFERENCES recipients(id) ON DELETE CASCADE,campaign TEXT REFERENCES campaigns(id) ON DELETE CASCADE,type TEXT NOT NULL,url TEXT DEFAULT '',created TEXT NOT NULL,external_id TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS recipients_queue ON recipients(campaign,status,next_at);
CREATE INDEX IF NOT EXISTS recipients_message ON recipients(message_id);
CREATE INDEX IF NOT EXISTS events_campaign ON events(campaign,created);
CREATE INDEX IF NOT EXISTS contacts_audience ON contacts(audience);

CREATE TABLE IF NOT EXISTS inbound_events(id TEXT PRIMARY KEY,payload TEXT NOT NULL,status TEXT DEFAULT 'pending',attempts INTEGER DEFAULT 0,created TEXT NOT NULL);
