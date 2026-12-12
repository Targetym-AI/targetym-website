import Script from 'next/script';

/* Assistant de chat (dépôt AGILTYM/agiltym-chatbot) : un bouton qui ouvre la fenêtre de chat dans une
   iframe servie par le service du chat. Rien n'est affiché tant que NEXT_PUBLIC_CHAT_URL n'est pas défini. */
export default function AssistantChat() {
  const base = process.env.NEXT_PUBLIC_CHAT_URL;
  if (!base) return null;
  return <Script id="assistant-chat" src={`${base.replace(/\/$/, '')}/chat/targetym/bulle.js`} strategy="lazyOnload" />;
}
