// Read-only MCP endpoint for the private health metrics already served by
// /api/ranjan-health-metrics. Authentication uses the existing health key.
const { createHash, timingSafeEqual } = require('crypto');
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');

const clean = (value) => String(value || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
const hash = (value) => createHash('sha256').update(clean(value)).digest();

function authorized(req, expected) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const supplied = match ? match[1] : '';
  return Boolean(expected) && timingSafeEqual(hash(supplied), hash(expected));
}

function createServer() {
  const server = new Server(
    { name: 'ranjan-health', version: '1.0.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [{
      name: 'get_health_metrics',
      description: 'Get daily Google Health metrics for the last 1–14 days, including steps, calories burned, heart rate, activity, sleep, HRV, oxygen saturation, and other available recovery metrics. Returns measurements only; it does not provide medical advice or food intake data.',
      inputSchema: {
        type: 'object',
        properties: {
          days: {
            type: 'integer',
            minimum: 1,
            maximum: 14,
            default: 14,
            description: 'Number of most recent days to return (1–14).',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== 'get_health_metrics') {
      return { content: [{ type: 'text', text: 'Unknown health tool.' }], isError: true };
    }

    const requestedDays = request.params.arguments?.days ?? 14;
    if (!Number.isInteger(requestedDays) || requestedDays < 1 || requestedDays > 14) {
      return { content: [{ type: 'text', text: 'days must be an integer from 1 to 14.' }], isError: true };
    }

    const deployment = process.env.VERCEL_URL;
    const baseUrl = (process.env.HEALTH_API_BASE_URL || (deployment ? `https://${deployment}` : '')).replace(/\/$/, '');
    if (!baseUrl || !process.env.HEALTH_ACCESS_KEY) {
      return { content: [{ type: 'text', text: 'Health MCP is not configured on the server.' }], isError: true };
    }

    try {
      const response = await fetch(`${baseUrl}/api/ranjan-health-metrics`, {
        headers: { 'x-health-key': process.env.HEALTH_ACCESS_KEY },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('health data request failed');
      const data = await response.json();
      const result = {
        days: (data.days || []).slice(-requestedDays),
        unavailableMetrics: data.unavailableMetrics || [],
        dataLimitations: [
          'This source reports activity and health measurements, not food or calorie intake.',
          'It does not include personal bodyweight, age, dietary preferences, or stated fitness goals.',
          'Calories are estimated energy burned from the health provider, not calories consumed.',
        ],
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }],
        structuredContent: result,
      };
    } catch (_error) {
      return { content: [{ type: 'text', text: 'Health data is currently unavailable.' }], isError: true };
    }
  });

  return server;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex');

  const expected = clean(process.env.HEALTH_ACCESS_KEY);
  if (!authorized(req, expected)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  try {
    await transport.handleRequest(req, res, req.body);
  } finally {
    await transport.close();
    await server.close();
  }
};
