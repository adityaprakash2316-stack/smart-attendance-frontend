-- Messages table
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id text NOT NULL,
  sender_name text NOT NULL,
  session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  subject text,
  content text NOT NULL,
  message_type text NOT NULL DEFAULT 'announcement',
  target_type text NOT NULL DEFAULT 'class',
  pinned boolean NOT NULL DEFAULT false,
  scheduled_at timestamp with time zone,
  sent_at timestamp with time zone DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Message recipients table
CREATE TABLE public.message_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES public.messages(id) ON DELETE CASCADE NOT NULL,
  recipient_id text NOT NULL,
  recipient_name text NOT NULL,
  status text NOT NULL DEFAULT 'sent',
  delivered_at timestamp with time zone,
  seen_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Message attachments
CREATE TABLE public.message_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES public.messages(id) ON DELETE CASCADE NOT NULL,
  file_name text NOT NULL,
  file_url text NOT NULL,
  file_type text NOT NULL DEFAULT 'link',
  file_size integer,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;

-- Permissive policies (no auth yet)
CREATE POLICY "Allow all access to messages" ON public.messages FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to message_recipients" ON public.message_recipients FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to message_attachments" ON public.message_attachments FOR ALL USING (true) WITH CHECK (true);

-- Enable realtime for messages and recipients
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.message_recipients;

-- Storage bucket for attachments
INSERT INTO storage.buckets (id, name, public) VALUES ('message-attachments', 'message-attachments', true);
CREATE POLICY "Allow public read on message-attachments" ON storage.objects FOR SELECT USING (bucket_id = 'message-attachments');
CREATE POLICY "Allow public insert on message-attachments" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'message-attachments');