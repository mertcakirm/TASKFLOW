const { z } = require('zod');
const { operations } = require('../routes/createRouter');

const FILE = { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } };

const toJsonSchema = (schema, io = 'input') => {
  const { $schema, ...jsonSchema } = z.toJSONSchema(schema, { io });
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

  const { properties, required = [] } = toJsonSchema(query);
  return [
    ...pathParameters,
    ...Object.entries(properties).map(([name, schema]) => ({
      name,
      in: 'query',
      required: required.includes(name),
      schema,
    })),
  ];
};

const toOperation = (operation) => ({
  tags: [operation.tag],
  summary: operation.summary + (operation.roles ? ` (rol: ${operation.roles.join(', ')})` : ''),
  ...(operation.auth && { security: [{ bearerAuth: [] }] }),
  parameters: parameters(operation),
  ...(operation.body && {
    requestBody: { required: true, content: { 'application/json': { schema: toJsonSchema(operation.body) } } },
  }),
  ...(operation.upload && { requestBody: { required: true, content: FILE } }),
  responses: {
    [operation.status]: {
      description: 'Başarılı',
      ...(operation.download && { content: FILE }),
      ...(operation.response && {
        content: { 'application/json': { schema: toJsonSchema(operation.response, 'output') } },
      }),
    },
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
