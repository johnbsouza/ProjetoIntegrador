import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';

export const HORARIO_ABERTURA = '08:00';
export const HORARIO_FECHAMENTO = '20:00';
export const INTERVALO_MINUTOS = 30;

export function normalizarTexto(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function parseNumeroMonetario(valorBruto) {
  if (typeof valorBruto === 'number') {
    return Number.isNaN(valorBruto) ? 0 : valorBruto;
  }
  if (typeof valorBruto === 'string') {
    const limpo = valorBruto
      .replace(/[R$\s%]/g, '')
      .replace(/\./g, '')
      .replace(',', '.');
    const num = Number(limpo);
    return Number.isNaN(num) ? 0 : num;
  }
  return 0;
}

export function extrairPercentualComissao(dadosUsuario, fallback = 50) {
  if (!dadosUsuario || typeof dadosUsuario !== 'object') return fallback;
  const candidatos = [
    dadosUsuario.comissao,
    dadosUsuario.percentualComissao,
    dadosUsuario.comissaoPercentual,
    dadosUsuario.taxaComissao,
  ];
  for (const cand of candidatos) {
    if (cand !== undefined && cand !== null && cand !== '') {
      const num = parseNumeroMonetario(cand);
      if (num >= 0) return num;
    }
  }
  return fallback;
}

export function extrairValorServico(item) {
  if (!item || typeof item !== 'object') return 0;
  const direto =
    parseNumeroMonetario(item.valor) ||
    parseNumeroMonetario(item.valorTotal) ||
    parseNumeroMonetario(item.preco) ||
    parseNumeroMonetario(item.total);

  if (direto > 0) return direto;

  if (Array.isArray(item.servicos) && item.servicos.length > 0) {
    return item.servicos.reduce((acc, s) => {
      return acc + (parseNumeroMonetario(s?.valor) || parseNumeroMonetario(s?.preco));
    }, 0);
  }

  return 0;
}

export function formatarDataChave(dataObj) {
  if (!(dataObj instanceof Date) || Number.isNaN(dataObj.getTime())) {
    return '';
  }
  const ano = dataObj.getFullYear();
  const mes = String(dataObj.getMonth() + 1).padStart(2, '0');
  const dia = String(dataObj.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function formatarMesChave(dataObj) {
  if (!(dataObj instanceof Date) || Number.isNaN(dataObj.getTime())) {
    return '';
  }
  const ano = dataObj.getFullYear();
  const mes = String(dataObj.getMonth() + 1).padStart(2, '0');
  return `${ano}-${mes}`;
}

export function parseDataChave(dataChave) {
  if (!dataChave || typeof dataChave !== 'string') return null;
  const partes = dataChave.trim().split('-').map(Number);
  if (partes.length !== 3 || partes.some(Number.isNaN)) return null;
  return new Date(partes[0], partes[1] - 1, partes[2], 12, 0, 0);
}

export function diaEstaAberto(dataObj) {
  if (!dataObj) return false;
  const diaSemana = dataObj.getDay();
  return diaSemana >= 1 && diaSemana <= 5;
}

export function gerarSlotsMeiaHora(dataObj) {
  if (!diaEstaAberto(dataObj)) return [];

  const slots = [];
  let minutosAtual = 8 * 60;
  const limiteFim = 20 * 60;

  while (minutosAtual + INTERVALO_MINUTOS <= limiteFim) {
    const horas = String(Math.floor(minutosAtual / 60)).padStart(2, '0');
    const mins = String(minutosAtual % 60).padStart(2, '0');
    slots.push(`${horas}:${mins}`);
    minutosAtual += INTERVALO_MINUTOS;
  }

  return slots;
}

export function obterDataChaveAgendamento(item) {
  if (typeof item?.data === 'string' && /^\d{4}-\d{2}-\d{2}/.test(item.data.trim())) {
    return item.data.trim().slice(0, 10);
  }
  if (
    typeof item?.dataAgendamento === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(item.dataAgendamento.trim())
  ) {
    return item.dataAgendamento.trim().slice(0, 10);
  }
  if (item?.dataHora?.toDate) {
    return formatarDataChave(item.dataHora.toDate());
  }
  if (item?.data?.toDate) {
    return formatarDataChave(item.data.toDate());
  }
  return '';
}

export function obterHoraAgendamento(item) {
  const bruto = item?.hora || item?.horario || item?.slot || '';
  if (typeof bruto === 'string' && bruto.trim()) {
    const match = bruto.trim().match(/^(\d{1,2}):(\d{2})/);
    if (match) {
      return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`;
    }
    return bruto.trim();
  }
  if (item?.dataHora?.toDate) {
    const dt = item.dataHora.toDate();
    return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  }
  return '';
}

export function agendamentoOcupaHorario(item) {
  const status = normalizarTexto(item?.status);
  return status !== 'cancelado' && status !== 'cancelada';
}

export function agendamentoEstaConcluido(item) {
  const status = normalizarTexto(item?.status);
  return status === 'concluido' || status === 'concluida' || status === 'finalizado';
}

export function pertenceAoProfissional(item, referencia) {
  if (!item || !referencia) return false;

  const listaIdsReferencia = new Set(
    [
      ...(Array.isArray(referencia.ids) ? referencia.ids : []),
      referencia.uid,
      referencia.docId,
    ]
      .filter(Boolean)
      .map((v) => String(v).trim())
  );

  const candidatosItem = [
    item.profissionalId,
    item.profissionalUid,
    item.profissionalDocId,
    item.idProfissional,
    item.uidProfissional,
    item.funcionarioId,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim());

  for (const cand of candidatosItem) {
    if (listaIdsReferencia.has(cand)) {
      return true;
    }
  }

  const emailRef = normalizarTexto(referencia.email);
  const emailItem = normalizarTexto(item.profissionalEmail);
  if (emailRef && emailItem && emailRef === emailItem) {
    return true;
  }

  const nomeRef = normalizarTexto(referencia.nome);
  const nomeItem = normalizarTexto(item.profissionalNome);
  if (nomeRef && nomeItem && nomeRef === nomeItem) {
    return true;
  }

  return false;
}

export async function concluirAgendamentoComComissao(agendamentoItem, percentualOverride = null) {
  if (!agendamentoItem?.id) return;

  let percentual = percentualOverride;

  if (percentual === null || percentual === undefined) {
    percentual = extrairPercentualComissao(
      {
        comissao: agendamentoItem.comissaoPercentual ?? agendamentoItem.comissao,
      },
      null
    );
  }

  if (percentual === null || percentual === undefined) {
    try {
      const snapUsuarios = await getDocs(collection(db, 'usuarios'));
      const listaUsuarios = snapUsuarios.docs.map((d) => ({ id: d.id, ...d.data() }));
      const profDoc = listaUsuarios.find((u) =>
        pertenceAoProfissional(agendamentoItem, {
          ids: [u.id, u.uid, u.userId].filter(Boolean),
          uid: u.uid || u.id,
          docId: u.id,
          email: u.email,
          nome: u.nome,
        })
      );
      percentual = extrairPercentualComissao(profDoc, 50);
    } catch (erro) {
      console.error('Erro ao buscar percentual de comissão da profissional:', erro);
      percentual = 50;
    }
  }

  const valorServico = extrairValorServico(agendamentoItem);
  const valorComissaoCalculado = Number(((valorServico * percentual) / 100).toFixed(2));
  const dataChave =
    obterDataChaveAgendamento(agendamentoItem) || formatarDataChave(new Date());

  await updateDoc(doc(db, 'agendamentos', agendamentoItem.id), {
    status: 'concluido',
    valor: valorServico,
    comissaoPercentual: percentual,
    valorComissao: valorComissaoCalculado,
    concluidoEm: serverTimestamp(),
  });

  await setDoc(
    doc(db, 'caixa', `agendamento_${agendamentoItem.id}`),
    {
      tipo: 'entrada',
      origem: 'agendamento',
      agendamentoId: agendamentoItem.id,
      descricao: `${agendamentoItem.servicoNome || 'Atendimento'} - ${
        agendamentoItem.clienteNome || 'Cliente'
      }`,
      valor: valorServico,
      comissaoProfissional: valorComissaoCalculado,
      profissionalId: agendamentoItem.profissionalId || null,
      profissionalNome: agendamentoItem.profissionalNome || 'Profissional',
      data: dataChave,
      criadoEm: serverTimestamp(),
    },
    { merge: true }
  );
}

export function observarAgendamentosProfissional(
  referenciaProfissional,
  onAtualizar,
  onErro
) {
  const q = query(collection(db, 'agendamentos'));

  return onSnapshot(
    q,
    (snapshot) => {
      const lista = snapshot.docs
        .map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }))
        .filter((item) => pertenceAoProfissional(item, referenciaProfissional))
        .map((item) => {
          const dataChave = obterDataChaveAgendamento(item);
          const horaFormatada = obterHoraAgendamento(item);
          return {
            ...item,
            dataChave,
            horaFormatada,
          };
        })
        .sort((a, b) => {
          const chaveA = `${a.dataChave || '9999-99-99'} ${a.horaFormatada || '99:99'}`;
          const chaveB = `${b.dataChave || '9999-99-99'} ${b.horaFormatada || '99:99'}`;
          return chaveA.localeCompare(chaveB);
        });

      onAtualizar(lista);
    },
    (erro) => {
      if (onErro) onErro(erro);
    }
  );
}

export function observarHorariosOcupadosProfissional(
  profissionalObj,
  dataChave,
  onAtualizar,
  onErro
) {
  const referencia =
    typeof profissionalObj === 'string'
      ? { ids: [profissionalObj], docId: profissionalObj, uid: profissionalObj }
      : {
          ids: [
            profissionalObj?.id,
            profissionalObj?.uid,
            profissionalObj?.userId,
          ].filter(Boolean),
          docId: profissionalObj?.id || null,
          uid: profissionalObj?.uid || profissionalObj?.userId || null,
          email: profissionalObj?.email || null,
          nome: profissionalObj?.nome || null,
        };

  if (referencia.ids.length === 0 || !dataChave) {
    onAtualizar(new Set());
    return () => {};
  }

  let ocupadosAgendamentos = new Set();
  const bloqueiosPorChave = new Map();

  function emitirCombinado() {
    let diaInteiro = false;
    const manuais = new Set();

    bloqueiosPorChave.forEach((dados) => {
      if (dados?.diaInteiroBloqueado) {
        diaInteiro = true;
      }
      if (Array.isArray(dados?.horariosBloqueados)) {
        dados.horariosBloqueados.forEach((h) => manuais.add(h));
      }
    });

    if (diaInteiro) {
      const dt = parseDataChave(dataChave);
      onAtualizar(new Set(gerarSlotsMeiaHora(dt)));
      return;
    }

    onAtualizar(new Set([...ocupadosAgendamentos, ...manuais]));
  }

  const unsubAgendamentos = onSnapshot(
    query(collection(db, 'agendamentos')),
    (snapshot) => {
      const novoSet = new Set();
      snapshot.docs.forEach((docSnap) => {
        const item = { id: docSnap.id, ...docSnap.data() };
        const dataItem = obterDataChaveAgendamento(item);
        if (
          dataItem === dataChave &&
          pertenceAoProfissional(item, referencia) &&
          agendamentoOcupaHorario(item)
        ) {
          const hora = obterHoraAgendamento(item);
          if (hora) novoSet.add(hora);
        }
      });
      ocupadosAgendamentos = novoSet;
      emitirCombinado();
    },
    (erro) => {
      if (onErro) onErro(erro);
    }
  );

  const unsubsBloqueios = referencia.ids.map((idCandidato) => {
    const chaveDoc = `${idCandidato}_${dataChave}`;
    return onSnapshot(
      doc(db, 'bloqueiosAgenda', chaveDoc),
      (docSnap) => {
        if (!docSnap.exists()) {
          bloqueiosPorChave.delete(chaveDoc);
        } else {
          bloqueiosPorChave.set(chaveDoc, docSnap.data());
        }
        emitirCombinado();
      },
      (erro) => {
        if (onErro) onErro(erro);
      }
    );
  });

  return () => {
    unsubAgendamentos();
    unsubsBloqueios.forEach((fn) => fn());
  };
}