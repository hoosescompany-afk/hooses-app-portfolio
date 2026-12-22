import { useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CamposDaEmpresa } from "./CamposDaEmpresa";
import { EMPRESA_VAZIA, escritaDaEmpresa, novoIdDaEmpresa, problemasDaEmpresa, temProblemas } from "../empresas/modelo";
import type { Empresa, EmpresaEscrita } from "../empresas/modelo";
import { criarEmpresa, mudarEmpresa, useEmpresas } from "../empresas/loja";
import "../app/empresa.css";
import "../app/folhas-da-casa.css";

/** A folha de uma empresa que arrenda: acrescentar uma (com o id fixado ao
 *  abrir, para um "Acrescentar" repetido não a duplicar) ou mudar os dados de
 *  uma que já existe. A gestão só precisa da firma e do email para mandar a
 *  ligação, e a empresa preenche o resto; pode também escrever tudo aqui, se
 *  tiver a certidão permanente. Não se fecha sozinha: diz o que fez a quem a
 *  abriu (`aoGuardar`), e a recusa da loja fica dentro dela. */
export function FolhaDaEmpresa({ aberta, empresa, aoFechar, aoGuardar }: {
  aberta: boolean;
  /** A empresa a mudar, ou nada para acrescentar uma. */
  empresa?: Empresa;
  aoFechar: () => void;
  aoGuardar: (empresa: Empresa, frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const empresas = useEmpresas();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrita, setEscrita] = useState<EmpresaEscrita>(EMPRESA_VAZIA);
  const [vistos, setVistos] = useState<ReadonlySet<string>>(new Set());
  const [razao, setRazao] = useState<string | null>(null);
  const [idNovo, setIdNovo] = useState(novoIdDaEmpresa);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrita(empresa ? escritaDaEmpresa(empresa) : EMPRESA_VAZIA);
      setVistos(new Set());
      setRazao(null);
      if (!empresa) setIdNovo(novoIdDaEmpresa());
    }
  }

  const problemas = problemasDaEmpresa(escrita, { completa: false, antes: empresa, outras: empresas });
  const mudar = (parte: Partial<EmpresaEscrita>) => { setEscrita((e) => ({ ...e, ...parte })); setRazao(null); };
  const ver = (campo: string) => setVistos((v) => (v.has(campo) ? v : new Set(v).add(campo)));

  async function guardar() {
    setVistos(new Set([
      "firma", "nipc", "sede", "codigoPostal", "localidade", "certidaoPermanente", "representantes", "contactoNome",
      "email", "telefone", ...escrita.representantes.map((_, i) => `representante-${i}`),
    ]));
    if (temProblemas(problemas)) {
      requestAnimationFrame(() => corpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const feito = empresa ? await mudarEmpresa(empresa.id, escrita) : await criarEmpresa(escrita, idNovo);
    if (!feito.ok) { setRazao(feito.razao); return; }
    aoGuardar(feito.empresa, feito.frase);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={empresa ? "Dados da empresa" : "Nova empresa"}
      subtitulo={empresa ? empresa.firma : "A empresa que arrenda para quem lá vai morar"}
      rodape={(
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>
            {empresa ? "Guardar" : "Acrescentar"}
          </BotaoDeGuardar>
        </>
      )}
    >
      <div ref={corpo} className="folha-da-casa">
        {!empresa && (
          <Nota>
            Basta a firma e o email de quem trata do arrendamento: a empresa recebe uma ligação para escrever o resto. Se
            tiver a certidão permanente, pode escrever tudo já aqui.
          </Nota>
        )}
        <CamposDaEmpresa
          id={id}
          escrita={escrita}
          problemas={problemas}
          vistos={vistos}
          completa={false}
          mudar={mudar}
          ver={ver}
        />
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
