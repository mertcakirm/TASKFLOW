const { z } = require('zod');
const { operations } = require('../routes/createRouter');

const toJsonSchema = (schema) => {
  const { $schema, ...jsonSchema } = z.toJSONSchema(schema, { io: 'input' });
  return jsonSchema;
};

const parameters = ({ path, query }) => {
  const pathParameters = [...path.matchAll(/:(\w+)/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string' },
  }));
  if (!query) return pathParameters;

  const { properties } = toJsonSchema(query);
  return [...pathParameters, ...Object.entries(properties).map(([name, schema]) => ({ name, in: 'query', schema }))];
};

const toOperation = (operation) => ({
  tags: [operation.tag],
  summary: operation.summary + (operation.roles ? ` (rol: ${operation.roles.join(', ')})` : ''),
  ...(operation.auth && { security: [{ bearerAuth: [] }] }),
  parameters: parameters(operation),
  ...(operation.body && {
    requestBody: { required: true, content: { 'application/json': { schema: toJsonSchema(operation.body) } } },
  }),
  responses: {
    [operation.status]: { description: 'Başarılı' },
    default: {
      description: 'Hata',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
    },
  },
});

const buildOpenApi = () => {
  const paths = {};
  for (const operation of operations) {
    const path = operation.path.replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
    paths[path] = { ...paths[path], [operation.method]: toOperation(operation) };
  }

  return {
    openapi: '3.1.0',
    info: { title: 'TaskFlow API', version: '1.0.0' },
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Error: {
          type: 'object',
          required: ['success', 'code', 'message'],
          properties: {
            success: { const: false },
            code: { type: 'string', examples: ['VALIDATION_ERROR'] },
            message: { type: 'string' },
            details: { type: 'array', items: { type: 'object' } },
          },
        },
      },
    },
  };
};

module.exports = buildOpenApi;
