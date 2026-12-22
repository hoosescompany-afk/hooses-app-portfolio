import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // A biblioteca do PDF so se importa dentro de um import() dinamico, e o Vite
  // so a descobre quando se gera o primeiro contrato: prepara-a nessa altura e
  // recarrega a pagina, e o clique perde-se. Assim fica preparada ao arrancar.
  optimizeDeps: {
    include: ['@react-pdf/renderer'],
  },
  server: {
    // O 5173 costuma estar ocupado pela outra app Hooses, por isso este fica
    // no 5174. A variavel PORT continua a mandar, para quem arranca por fora.
    port: Number(process.env.PORT) || 5174,
    // Sem isto o Node 17+ resolve "localhost" para ::1 e o servidor fica so em
    // IPv6: o Chrome tenta 127.0.0.1, leva recusa e nao abre. `true` escuta em
    // todas as interfaces, o que resolve isso e ainda deixa abrir a app no
    // telemovel pelo IP da rua local, que nesta app faz falta.
    host: true,
    // O Vite recusa pedidos cujo cabecalho Host nao reconhece, que e a defesa
    // contra rebinding de DNS. Um tunel chega com o dominio dele, e sem isto
    // devolve "Blocked request". Abre-se so para o localtunnel, e nao para
    // todos os hosts: a protecao fica de pe para o resto.
    allowedHosts: ['.loca.lt'],
    // O servidor de desenvolvimento serve qualquer ficheiro da pasta da app, e
    // com `host: true` isso quer dizer a qualquer pessoa na mesma rede. O
    // `acessos.txt` guarda chaves de API e saia inteiro em /acessos.txt. A
    // lista substitui a do Vite, por isso as quatro primeiras sao as dele.
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', 'acessos.txt', '*.key'],
    },
  },
  // O `vite preview` serve a build: um ficheiro de JS e um de CSS, em vez das
  // dezenas de modulos soltos do servidor de desenvolvimento. E o que passa
  // por um tunel gratuito sem 502, e o que se usa para mostrar a app a alguem
  // fora da rede. Sem HMR, portanto sem o socket que o tunel tambem nao deixa
  // passar: para ver as alteracoes e preciso voltar a construir.
  preview: {
    port: Number(process.env.PORT_PREVIEW) || 4174,
    host: true,
    allowedHosts: ['.loca.lt'],
  },
})
