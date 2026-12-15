# TeckPink Financeiro

O site usa o Supabase para que duas contas autorizadas possam consultar e alterar os mesmos lançamentos em aparelhos diferentes. O login é individual; os dados financeiros são compartilhados.

## Configuração do Supabase

1. Crie um projeto no [Supabase](https://supabase.com/) e execute `supabase/schema.sql` no SQL Editor.
2. Em **Authentication → Users**, crie/invite as duas contas que poderão usar o site. Desative o cadastro público de usuários nas configurações de autenticação.
3. Autorize essas duas contas executando no SQL Editor, substituindo pelos e-mails usados no passo anterior:

   ```sql
   insert into public.finance_members (user_id)
   select id from auth.users
   where email in ('pessoa1@exemplo.com', 'pessoa2@exemplo.com')
   on conflict (user_id) do nothing;
   ```

4. Copie a URL do projeto e a chave pública `anon`/`publishable` em **Project Settings → API** para `url` e `anonKey` em `supabase-config.js`. Essa chave pública pode ser servida pelo site; nunca coloque a chave `service_role` no navegador.
5. Publique os arquivos do repositório no GitHub Pages. As duas pessoas entram com os e-mails e senhas provisionados no Supabase.

O banco permite acesso somente a usuários autenticados incluídos em `finance_members`; as políticas RLS aplicam essa restrição também às operações feitas diretamente pela API. Não habilite cadastro público. Para autorizar outra pessoa, adicione a conta dela à tabela `finance_members`.

## Dados já salvos neste navegador

No primeiro acesso com cada conta, o site oferece mesclar os lançamentos antigos encontrados naquele navegador com os dados compartilhados. Também é possível usar **Backup → Importar backup** para importar um arquivo JSON; a importação não apaga registros que já estão na nuvem.
