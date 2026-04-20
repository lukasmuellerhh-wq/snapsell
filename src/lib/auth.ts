import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { db } from './postgres'

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const { auth, handlers, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    Credentials({
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials)
        if (!parsed.success) return null

        const { email, password } = parsed.data

        const rows = await db`
          SELECT id, email, password_hash
          FROM users
          WHERE email = ${email}
          LIMIT 1
        `
        const user = rows[0]
        if (!user) return null

        const valid = await bcrypt.compare(password, user.password_hash as string)
        if (!valid) return null

        return { id: user.id as string, email: user.email as string }
      },
    }),
  ],

  pages: {
    signIn: '/login',
  },

  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.id = user.id
      return token
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string
      return session
    },
  },
})
