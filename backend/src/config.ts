import dotenv from 'dotenv'
import path from 'path'

// Load environment variables from .env in root
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Set ${name} in your .env file. See .env.example.`)
  return value
}

export const config = {
  port: process.env.PORT ? parseInt(process.env.PORT) : 3001,
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  operatorPassword: required('OPERATOR_PASSWORD'),
  adminPassword: required('ADMIN_PASSWORD'),
  nodeEnv: process.env.NODE_ENV || 'development'
}
