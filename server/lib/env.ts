import { z } from 'zod'

const schema = z.object({
  DATABASE_URL_APP: z.string().min(1),
  DATABASE_URL_AUTH: z.string().min(1),
  REDIS_URL: z.string().min(1),
  MASTER_KEY: z.string().refine(v => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64'),
  JWT_SECRET: z.string().min(32),
  // Comma separated origins allowed over plain http / private network (the bundled FreeLLMAPI).
  TRUSTED_LLM_ORIGINS: z.string().default(''),
  SEARXNG_URL: z.string().default('http://searxng:8080'),
  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_API: z.string().default('https://api.telegram.org'),
  MCP_REGISTRY: z.string().default('https://registry.modelcontextprotocol.io'),
  FILES_DIR: z.string().default('./data/files'),
})

let cached: z.infer<typeof schema> | undefined
// Parsed on first use so that `next build` does not need secrets.
export const env = () => (cached ??= schema.parse(process.env))
