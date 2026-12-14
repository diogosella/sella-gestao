# Sella · Gestão do estúdio

Sistema para gerenciar alunos, agenda, tarefas e confirmações de pagamento de um estúdio de pilates. Interface React/TypeScript, API Flask e persistência no Supabase, com acesso para uma conta administrativa.

Inclui PWA instalável. Os dados exigem internet; a abertura offline apresenta uma orientação em português. Pagamentos registram método e mês de referência, sem envio de comprovantes.

- [Publicar na Vercel](docs/publicacao-vercel.md)
- [Executar a interface localmente](my-app/README.md)
- [Configurar e executar a API](backend/README.md)
- [Esquema e migrações do Supabase](supabase/README.md)

Na Vercel, importar a **raiz deste repositório** com o preset **Flask**. A configuração de build já está em `vercel.json`; as variáveis de ambiente são cadastradas no painel da hospedagem. Credenciais e bancos locais ficam fora do Git e da implantação.
