# Escalas Mídia

Sistema web responsivo para escalas do Ministério de Mídia, com funções PC, Notebook e Câmera.

## Recursos incluídos
- Login e cadastro de membros pelo Supabase Auth.
- Perfis de administrador e membro.
- Criação de cultos regulares, extraordinários, semanas especiais e eventos.
- Escalas para qualquer data e horário.
- Regra no banco de dados para impedir a mesma pessoa em duas funções no mesmo culto (`unique(service_id, member_id)`).
- Solicitação de troca com motivo e indicação opcional de substituto.
- Aprovação/recusa de solicitações pelo administrador.
- Visualização de escalas e das próprias funções.

## Configuração
1. Crie um projeto no Supabase.
2. Abra o SQL Editor e execute `supabase/schema.sql`.
3. Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com a URL e a chave pública (anon/publishable) do projeto.
4. Instale Node.js (versão LTS).
5. No terminal, dentro da pasta:
   ```bash
   npm install
   npm run dev
   ```
6. Para publicar, envie o projeto ao GitHub e conecte o repositório ao Vercel ou Netlify. Configure as mesmas variáveis de ambiente no painel de hospedagem.

## Tornar o primeiro administrador
Depois de criar a conta normalmente, execute no SQL Editor:
```sql
update public.profiles
set role = 'admin'
where email = 'seu-email@exemplo.com';
```
Saia e entre novamente no site.

## Observações de segurança
- Use somente a chave pública anon/publishable no frontend.
- Nunca coloque `service_role` no site.
- As políticas RLS protegem operações administrativas.
- A aprovação de troca atualiza a pessoa atribuída quando há substituto indicado. Se a solicitação for aprovada sem indicação, o administrador deve editar a escala e definir o substituto manualmente.
