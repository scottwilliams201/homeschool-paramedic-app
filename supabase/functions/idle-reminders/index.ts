// Runs once a day (see schedule.sql). Emails paying students who have not opened the app for two months,
// so nobody keeps paying for something they forgot about. At most one email every two months per student.
// Needs SMTP_USER and SMTP_PASS (a Google app password) and CRON_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@7';
import { reminder } from './email.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const secret = Deno.env.get('CRON_SECRET');

Deno.serve(async req => {
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('no', { status: 401 });
  const { data, error } = await db.rpc('idle_subscribers');
  if (error) { console.error(error); return new Response('failed', { status: 500 }); }
  const mail = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: Deno.env.get('SMTP_USER')!, pass: Deno.env.get('SMTP_PASS')! } });
  let sent = 0;
  for (const s of data) {
    try {
      await mail.sendMail({ from: '"Homeschool Paramedic" <support@homeschoolparamedic.com>', to: s.email, ...reminder(s) });
      const r = await db.rpc('mark_reminded', { uid: s.user_id });
      if (r.error) throw r.error;
      sent++;
    } catch (e) { console.error('reminder failed', s.user_id, e); }
  }
  return Response.json({ due: data.length, sent });
});
