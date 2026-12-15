import { buscarCentralDeAjuda } from './help-center'
import { perguntarComOpcoes, transferirParaAnalista } from './conversation'
import { montarRascunho, proporComplemento, proporReabertura } from './drafts'
import { consultarChamado, listarMeusChamados } from './tickets'
import { registrarEntendimento } from './understanding'

export const agentTools = {
  registrar_entendimento: registrarEntendimento,
  buscar_central_de_ajuda: buscarCentralDeAjuda,
  listar_meus_chamados: listarMeusChamados,
  consultar_chamado: consultarChamado,
  montar_rascunho: montarRascunho,
  propor_complemento: proporComplemento,
  propor_reabertura: proporReabertura,
  perguntar_com_opcoes: perguntarComOpcoes,
  transferir_para_analista: transferirParaAnalista,
}

export { CONFIDENCE_THRESHOLD } from './context'
