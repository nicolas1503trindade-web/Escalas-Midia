# Escalas Mídia

Sistema web responsivo para as escalas do Ministério de Mídia, com funções **PC, Notebook e Câmera**.

## Recursos
- Login e cadastro de membros pelo Supabase Auth.
- Perfis de administrador e membro.
- Criação de cultos regulares, extraordinários, semanas especiais e eventos em qualquer data/horário.
- Escalas para PC, Notebook e Câmera.
- A mesma pessoa não pode ocupar duas funções no mesmo culto.
- Membros podem solicitar troca, informar o motivo e sugerir substituto.
- Administrador pode aprovar ou recusar solicitações.
- Atualização em tempo real pelo Supabase.

## Rodar localmente
1. Instale Node.js LTS.
2. Copie `.env.example` para `.env`.
3. Preencha:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` (chave pública `sb_publishable_`)
4. No terminal, execute:
   ```bash
   npm install
   npm run dev
   ```

## Banco de dados
O banco deste projeto já foi criado no Supabase. O arquivo `supabase/schema.sql` documenta as tabelas, políticas RLS e configuração de tempo real.

## Publicar na Vercel
1. Importe este repositório na Vercel.
2. Framework preset: **Vite**.
3. Build command: `npm run build`.
4. Output directory: `dist`.
5. Em Environment Variables, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
6. Clique em Deploy.

**Segurança:** nunca coloque a chave `sb_secret_` ou `service_role` no frontend ou no GitHub.