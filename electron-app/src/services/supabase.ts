import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://euvpiwteokjvlulwztit.supabase.co'
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV1dnBpd3Rlb2tqdmx1bHd6dGl0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxNDEzMTAsImV4cCI6MjA5MjcxNzMxMH0.mm6dhRrba0r6_H77zcp88ZkIV4cDbvTU66_biauMlPE'

console.log('Supabase URL:', supabaseUrl)
console.log('Supabase Key:', supabaseKey ? 'exists' : 'missing')

export const supabase = createClient(supabaseUrl, supabaseKey)
