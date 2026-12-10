import { createSupabaseStore } from './store.ts'
import { createOnlineServer } from './online.ts'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
const origins = (process.env.ONLINE_ORIGINS ?? 'http://127.0.0.1:5173,http://localhost:5173')
  .split(',').map(origin => origin.trim()).filter(Boolean)

if (!url || !key) throw new Error('Configura SUPABASE_URL y SUPABASE_SECRET_KEY para iniciar el servidor online.')

const { http } = createOnlineServer(createSupabaseStore(url, key), origins)
const port = Number(process.env.PORT ?? 3001)
http.listen(port, () => console.log(`Rued Chess online escucha en el puerto ${port}.`))
