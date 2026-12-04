# Modelos de e-mail do Atlas Control

Modelos em português, com o logo e as cores do Atlas Control, para os e-mails
automáticos enviados pelo Supabase (login/convite/senha).

Onde colar: painel do Supabase → projeto Atlas Control → **Authentication** →
**Emails** (ou "Email Templates") → escolha o modelo → cole o **Assunto** e o
conteúdo do arquivo em **Message body (HTML)** → **Save**.

| Modelo no Supabase   | Arquivo                   | Assunto sugerido                              |
|----------------------|---------------------------|-----------------------------------------------|
| Invite user          | `convite.html`            | Você foi convidado para o Atlas Control       |
| Reset password       | `redefinir-senha.html`    | Redefinição de senha — Atlas Control          |
| Confirm signup       | `confirmar-cadastro.html` | Confirme seu e-mail — Atlas Control           |
| Change email address | `alterar-email.html`      | Confirme o novo e-mail — Atlas Control        |

Observações:
- O logo é carregado de `https://atlascontrol.systems/icons/icon-128.png`.
  Se o domínio mudar, troque esse endereço nos 4 arquivos.
- `{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}` e `{{ .Data.nome }}`
  são preenchidos pelo Supabase na hora do envio. Não altere essas partes.
