export const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'CentralFinanças API',
    version: '1.0.0',
    description: 'Documentação e ambiente de testes interativo da API do CentralFinanças',
  },
  servers: [
    {
      url: 'http://localhost:3333',
      description: 'Servidor Local de Desenvolvimento',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Insira o token JWT gerado no login para autenticar as requisições.',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health Check'],
        summary: 'Verifica o status da API',
        responses: { 200: { description: 'API operando normalmente' } },
      },
    },

    '/auth/google': {
      post: {
        tags: ['Autenticação'],
        summary: 'Login/cadastro com conta Google',
        description:
          'Recebe o ID token entregue pelo botão do Google, valida no servidor e devolve o JWT do sistema. Cria a conta se o e-mail ainda não existir, ou vincula ao cadastro existente com o mesmo e-mail. Exige GOOGLE_CLIENT_ID configurado (503 caso contrário).',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['credential'],
                properties: { credential: { type: 'string', description: 'ID token (JWT) do Google' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Login realizado com sucesso' },
          401: { description: 'Token do Google inválido ou e-mail não verificado' },
          503: { description: 'Login com Google não configurado no servidor' },
        },
      },
    },

    // Auth
    '/auth/register': {
      post: {
        tags: ['Autenticação'],
        summary: 'Cadastro de novo usuário',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Ewerton Gomes' },
                  email: { type: 'string', example: 'ewerton@teste.com' },
                  password: { type: 'string', example: 'senha123456' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Usuário cadastrado com sucesso' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Autenticação'],
        summary: 'Autenticação de usuário',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'ewerton@teste.com' },
                  password: { type: 'string', example: 'senha123456' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Login realizado com sucesso' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Autenticação'],
        summary: 'Solicitar e-mail de redefinição de senha',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: { email: { type: 'string', example: 'ewerton@teste.com' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Resposta genérica, exista ou não a conta' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Autenticação'],
        summary: 'Redefinir a senha com o token recebido por e-mail',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token', 'password'],
                properties: {
                  token: { type: 'string' },
                  password: { type: 'string', example: 'NovaSenha@123' },
                },
              },
            },
          },
        },
        responses: {
          204: { description: 'Senha redefinida' },
          400: { description: 'Link inválido ou expirado' },
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Autenticação'],
        summary: 'Obter dados do usuário logado',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Perfil retornado com sucesso' } },
      },
    },

    // Cartão de crédito
    '/credit-card': {
      get: {
        tags: ['Cartão de crédito'],
        summary: 'Obter o cartão configurado (ou null)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Cartão ou null' } },
      },
      put: {
        tags: ['Cartão de crédito'],
        summary: 'Cadastrar ou atualizar os dias de fechamento e vencimento',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['closingDay', 'dueDay'],
                properties: {
                  closingDay: { type: 'integer', example: 5 },
                  dueDay: { type: 'integer', example: 12 },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Cartão salvo' } },
      },
      delete: {
        tags: ['Cartão de crédito'],
        summary: 'Remover a configuração do cartão',
        security: [{ bearerAuth: [] }],
        responses: { 204: { description: 'Cartão removido' } },
      },
    },
    '/credit-card/invoice': {
      get: {
        tags: ['Cartão de crédito'],
        summary: 'Fatura que vence no mês informado',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'month', in: 'query', required: true, schema: { type: 'integer' } },
          { name: 'year', in: 'query', required: true, schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Fatura com total, datas e compras' } },
      },
    },

    // Categorias
    '/categories': {
      post: {
        tags: ['Categorias'],
        summary: 'Criar uma nova categoria',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Lazer / Bar' },
                  color: { type: 'string', example: '#10B981' },
                  icon: { type: 'string', example: 'SportsEsportsRounded' },
                  budget: { type: 'number', example: 300 },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Categoria criada' } },
      },
      get: {
        tags: ['Categorias'],
        summary: 'Listar categorias do usuário',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Lista de categorias' } },
      },
    },
    '/categories/{id}': {
      put: {
        tags: ['Categorias'],
        summary: 'Atualizar uma categoria',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Categoria atualizada' } },
      },
      delete: {
        tags: ['Categorias'],
        summary: 'Deletar uma categoria',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 204: { description: 'Categoria excluída' } },
      },
    },

    // Transações
    '/transactions': {
      post: {
        tags: ['Transações'],
        summary: 'Criar uma nova transação/lançamento',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['description', 'amount', 'date', 'type'],
                properties: {
                  description: { type: 'string', example: 'Mercado' },
                  amount: { type: 'number', example: 150.0 },
                  date: { type: 'string', format: 'date-time', example: '2026-08-14T12:00:00.000Z' },
                  type: { type: 'string', enum: ['INCOME', 'EXPENSE'], example: 'EXPENSE' },
                  categoryId: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Transação criada' } },
      },
      get: {
        tags: ['Transações'],
        summary: 'Listar transações com filtros',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'month', in: 'query', schema: { type: 'integer' } },
          { name: 'year', in: 'query', schema: { type: 'integer' } },
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['INCOME', 'EXPENSE'] } },
        ],
        responses: { 200: { description: 'Lista de transações' } },
      },
    },    
    '/transactions/export': {
      get: {
        tags: ['Transações'],
        summary: 'Exportar lançamentos em CSV',
        description:
          'Aceita os mesmos filtros da listagem (a paginação é ignorada). O arquivo usa ";" como separador, vírgula decimal e BOM UTF-8 para abrir direto no Excel. Limite de 20.000 linhas.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'month', in: 'query', schema: { type: 'integer' } },
          { name: 'year', in: 'query', schema: { type: 'integer' } },
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['INCOME', 'EXPENSE'] } },
          { name: 'categoryId', in: 'query', schema: { type: 'string' } },
          { name: 'paymentMethod', in: 'query', schema: { type: 'string', example: 'DEBIT_CARD,PIX' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Arquivo CSV', content: { 'text/csv': { schema: { type: 'string' } } } },
        },
      },
    },
    '/transactions/summary': {
      get: {
        tags: ['Transações'],
        summary: 'Resumo mensal de receitas, despesas e saldo líquido',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Resumo financeiro calculado' } },
      },
    },
    '/transactions/{id}': {
      put: {
        tags: ['Transações'],
        summary: 'Atualizar transação',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Transação atualizada' } },
      },
      delete: {
        tags: ['Transações'],
        summary: 'Deletar transação',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 204: { description: 'Transação excluída' } },
      },
    },

    // Devedores
    '/debtors': {
      post: {
        tags: ['Devedores & Divisão'],
        summary: 'Cadastrar nova cobrança ou despesa dividida',
        description: 'Calcula a divisão automática entre você e os amigos informados, gerando as cobranças e o lançamento da sua parte.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['item', 'totalAmount', 'people'],
                properties: {
                  item: { type: 'string', example: 'Cerveja no bar' },
                  totalAmount: { type: 'number', example: 20.0 },
                  people: {
                    type: 'array',
                    items: { type: 'string' },
                    example: ['Fulano'],
                  },
                  mySplit: {
                    type: 'boolean',
                    default: true,
                    description: 'True se você participou do gasto (divide entre você e eles). False se for empréstimo.',
                  },
                  categoryId: { type: 'string', description: 'ID da categoria para a sua despesa pessoal' },
                  date: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Cobrança(s) e lançamento pessoal criados com sucesso' },
        },
      },
      get: {
        tags: ['Devedores & Divisão'],
        summary: 'Listar devedores e cobranças',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['PENDING', 'CHARGED', 'PAID'] },
            description: 'Filtrar por status: PENDING (Pendente), CHARGED (Cobrado) ou PAID (Pago)',
          },
        ],
        responses: { 200: { description: 'Lista de cobranças retornada' } },
      },
    },
    '/debtors/summary': {
      get: {
        tags: ['Devedores & Divisão'],
        summary: 'Resumo total a receber (Pendente + Cobrado) e total já liquidado',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Resumo de valores a receber' } },
      },
    },
    '/debtors/{id}': {
      put: {
        tags: ['Devedores & Divisão'],
        summary: 'Atualizar cobrança ou alternar status (ex: marcar como CHARGED ou PAID)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  personName: { type: 'string' },
                  item: { type: 'string' },
                  amount: { type: 'number' },
                  status: { type: 'string', enum: ['PENDING', 'CHARGED', 'PAID'] },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Cobrança atualizada' } },
      },
      delete: {
        tags: ['Devedores & Divisão'],
        summary: 'Deletar cobrança',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 204: { description: 'Cobrança excluída' } },
      },
    },
  },
};