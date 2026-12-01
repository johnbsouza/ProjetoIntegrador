import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  addDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import { dispararNotificacaoLocal } from '../../services/NotificacaoService';

const MARCA_DIA_INTEIRO = 'DIA_INTEIRO';

const SERVICOS_CATALOGO = [
  {
    id: 'srv-manicure-tradicional',
    nome: 'Manicure Tradicional',
    categoria: 'Unhas & Mãos',
    duracao: 45,
    preco: 45,
  },
  {
    id: 'srv-pedicure-tradicional',
    nome: 'Pedicure Tradicional',
    categoria: 'Unhas & Pés',
    duracao: 50,
    preco: 55,
  },
  {
    id: 'srv-esmaltacao-gel',
    nome: 'Esmaltação em Gel',
    categoria: 'Unhas & Mãos',
    duracao: 60,
    preco: 75,
  },
  {
    id: 'srv-alongamento-fibra',
    nome: 'Alongamento em Fibra de Vidro',
    categoria: 'Unhas & Mãos',
    duracao: 120,
    preco: 150,
  },
  {
    id: 'srv-spa-pes',
    nome: 'Spa dos Pés Relaxante',
    categoria: 'Spa & Bem-Estar',
    duracao: 60,
    preco: 90,
  },
  {
    id: 'srv-spa-maos',
    nome: 'Spa das Mãos & Hidratação',
    categoria: 'Spa & Bem-Estar',
    duracao: 40,
    preco: 60,
  },
  {
    id: 'srv-design-sobrancelhas',
    nome: 'Design de Sobrancelhas',
    categoria: 'Sobrancelhas & Facial',
    duracao: 35,
    preco: 50,
  },
  {
    id: 'srv-sobrancelha-henna',
    nome: 'Design com Henna',
    categoria: 'Sobrancelhas & Facial',
    duracao: 45,
    preco: 65,
  },
];

const HORARIOS_DISPONIVEIS = [
  '09:00',
  '10:00',
  '11:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
];

function formatarMoeda(valor) {
  return `R$ ${(Number(valor) || 0).toFixed(2).replace('.', ',')}`;
}

function gerarProximosDias(quantidade = 14) {
  const dias = [];
  const nomesSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const meses = [
    'jan',
    'fev',
    'mar',
    'abr',
    'mai',
    'jun',
    'jul',
    'ago',
    'set',
    'out',
    'nov',
    'dez',
  ];

  const base = new Date();
  for (let i = 0; i < quantidade; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const yyyy = String(d.getFullYear());
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    dias.push({
      iso: `${yyyy}-${mm}-${dd}`,
      formatada: `${dd}/${mm}/${yyyy}`,
      diaSemana: nomesSemana[d.getDay()],
      diaMes: `${dd} ${meses[d.getMonth()]}`,
    });
  }
  return dias;
}

function adicionarSemanas(dataIso, semanasExtra) {
  const [ano, mes, dia] = String(dataIso).split('-').map(Number);
  const d = new Date(ano, (mes || 1) - 1, dia || 1);
  d.setDate(d.getDate() + semanasExtra * 7);
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return {
    iso: `${yyyy}-${mm}-${dd}`,
    formatada: `${dd}/${mm}/${yyyy}`,
  };
}

export default function AgendarClienteScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { tema, config } = useAcessibilidade();
  const usuarioAtual = auth.currentUser;

  const diasDisponiveis = useMemo(() => gerarProximosDias(14), []);

  const [servicosFirestore, setServicosFirestore] = useState([]);
  const [profissionais, setProfissionais] = useState([]);
  const [profissionalSelecionado, setProfissionalSelecionado] = useState(null);
  const [dataSelecionada, setDataSelecionada] = useState(diasDisponiveis[0]?.iso || '');
  const [horarioSelecionado, setHorarioSelecionado] = useState('10:00');
  const [horariosOcupados, setHorariosOcupados] = useState([]);
  const [horariosBloqueados, setHorariosBloqueados] = useState([]);
  const [diaInteiroBloqueado, setDiaInteiroBloqueado] = useState(false);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const ehPacote = Boolean(params?.pacoteId || params?.nomePacote);
  const totalSessoesPacote = useMemo(() => {
    if (!ehPacote) return 1;
    const texto = `${params?.nomePacote || ''} ${params?.frequenciaSemanal || ''}`;
    return /4|seman/i.test(texto) ? 4 : 1;
  }, [ehPacote, params?.nomePacote, params?.frequenciaSemanal]);

  useEffect(() => {
    let ativo = true;

    async function carregarCatalogos() {
      try {
        const [snapServicos, snapUsuarios] = await Promise.all([
          getDocs(collection(db, 'servicos')),
          getDocs(collection(db, 'usuarios')),
        ]);

        if (!ativo) return;

        const listaServicos = [];
        snapServicos.forEach((docSnap) => {
          listaServicos.push({ id: docSnap.id, ...docSnap.data() });
        });
        setServicosFirestore(listaServicos);

        const listaProf = [];
        snapUsuarios.forEach((docSnap) => {
          const dados = docSnap.data();
          const papel = String(
            dados.nivelAcesso || dados.role || dados.tipo || dados.perfil || ''
          ).toLowerCase();
          if (papel.includes('prof') || papel.includes('manicure') || papel.includes('estet')) {
            listaProf.push({
              id: docSnap.id,
              nome: dados.nome || dados.nomeCompleto || 'Profissional',
              especialidade: dados.especialidade || 'Atendimento Geral',
            });
          }
        });

        if (listaProf.length > 0) {
          setProfissionais(listaProf);
          setProfissionalSelecionado(listaProf[0]);
        } else {
          const padrao = [
            { id: 'prof-1', nome: 'Camila Alves', especialidade: 'Unhas & Spa' },
            { id: 'prof-2', nome: 'Bruna Lima', especialidade: 'Gel & Alongamento' },
            { id: 'prof-3', nome: 'Letícia Rocha', especialidade: 'Sobrancelhas & Estética' },
          ];
          setProfissionais(padrao);
          setProfissionalSelecionado(padrao[0]);
        }
      } catch (error) {
        console.error('Erro ao carregar dados para agendamento:', error);
      } finally {
        if (ativo) setCarregandoDados(false);
      }
    }

    carregarCatalogos();
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (!dataSelecionada || !profissionalSelecionado?.id) {
      setHorariosOcupados([]);
      setHorariosBloqueados([]);
      setDiaInteiroBloqueado(false);
      return;
    }

    const qDia = query(
      collection(db, 'agendamentos'),
      where('data', '==', dataSelecionada)
    );

    const qBloqueios = query(
      collection(db, 'bloqueios_profissional'),
      where('idProfissional', '==', profissionalSelecionado.id),
      where('data', '==', dataSelecionada)
    );

    const unsubAgendamentos = onSnapshot(
      qDia,
      (snap) => {
        const ocupados = new Set();
        snap.forEach((docSnap) => {
          const dados = docSnap.data();
          const status = String(dados.status || '').toLowerCase();
          if (status === 'cancelado') return;
          const mesmoProf =
            (dados.profissionalId && dados.profissionalId === profissionalSelecionado.id) ||
            (dados.idProfissional && dados.idProfissional === profissionalSelecionado.id) ||
            (dados.profissionalNome &&
              dados.profissionalNome === profissionalSelecionado.nome);
          if (mesmoProf && dados.horario) {
            ocupados.add(dados.horario);
          }
        });
        setHorariosOcupados(Array.from(ocupados));
      },
      (error) => {
        console.error('Erro ao verificar horários ocupados:', error);
      }
    );

    const unsubBloqueios = onSnapshot(
      qBloqueios,
      (snap) => {
        const bloqueados = new Set();
        let bloqueioDia = false;

        snap.forEach((docSnap) => {
          const dados = docSnap.data();
          if (dados.horario === MARCA_DIA_INTEIRO || dados.diaInteiro === true) {
            bloqueioDia = true;
          } else if (dados.horario) {
            bloqueados.add(dados.horario);
          }
        });

        setDiaInteiroBloqueado(bloqueioDia);
        setHorariosBloqueados(Array.from(bloqueados));
      },
      (error) => {
        console.error('Erro ao verificar bloqueios da profissional:', error);
      }
    );

    return () => {
      unsubAgendamentos();
      unsubBloqueios();
    };
  }, [dataSelecionada, profissionalSelecionado?.id, profissionalSelecionado?.nome]);

  useEffect(() => {
    if (!horarioSelecionado) return;
    const indisponivel =
      diaInteiroBloqueado ||
      horariosOcupados.includes(horarioSelecionado) ||
      horariosBloqueados.includes(horarioSelecionado);

    if (indisponivel) {
      const proximoLivre = HORARIOS_DISPONIVEIS.find(
        (h) => !diaInteiroBloqueado && !horariosOcupados.includes(h) && !horariosBloqueados.includes(h)
      );
      setHorarioSelecionado(proximoLivre || '');
    }
  }, [diaInteiroBloqueado, horariosOcupados, horariosBloqueados, horarioSelecionado]);

  const servicosSelecionados = useMemo(() => {
    if (ehPacote) return [];
    const idsParam = String(params?.ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const base =
      servicosFirestore.length > 0
        ? servicosFirestore.map((item, idx) => ({
            id: item.id,
            nome: item.nome || `Serviço ${idx + 1}`,
            categoria: item.categoria || 'Serviços',
            duracao: Number(item.duracao) || 45,
            preco: Number(item.preco) || 0,
          }))
        : SERVICOS_CATALOGO;

    if (idsParam.length > 0) {
      const encontrados = base.filter((s) => idsParam.includes(s.id));
      if (encontrados.length > 0) return encontrados;
    }

    return [base[0]];
  }, [ehPacote, params?.ids, servicosFirestore]);

  const resumoItem = useMemo(() => {
    if (ehPacote) {
      const precoTotal = Number(params?.preco) || 0;
      return {
        titulo: params?.nomePacote || 'Pacote Promocional',
        subtitulo:
          totalSessoesPacote > 1
            ? `${totalSessoesPacote} sessões • 1 sessão por semana`
            : 'Pacote promocional',
        precoTotal,
        valorPorSessao:
          totalSessoesPacote > 1
            ? Number((precoTotal / totalSessoesPacote).toFixed(2))
            : precoTotal,
      };
    }

    const precoTotal = servicosSelecionados.reduce(
      (acc, item) => acc + (Number(item.preco) || 0),
      0
    );
    const duracaoTotal = servicosSelecionados.reduce(
      (acc, item) => acc + (Number(item.duracao) || 0),
      0
    );

    return {
      titulo: servicosSelecionados.map((s) => s.nome).join(', '),
      subtitulo:
        duracaoTotal > 0
          ? `${servicosSelecionados.length} ${
              servicosSelecionados.length === 1 ? 'serviço' : 'serviços'
            } • ${duracaoTotal} min`
          : `${servicosSelecionados.length} ${
              servicosSelecionados.length === 1 ? 'serviço' : 'serviços'
            }`,
      precoTotal,
      valorPorSessao: precoTotal,
    };
  }, [ehPacote, params?.nomePacote, params?.preco, totalSessoesPacote, servicosSelecionados]);

  async function confirmarAgendamento() {
    if (!usuarioAtual?.uid) {
      Alert.alert('Sessão expirada', 'Faça login novamente para agendar.');
      return;
    }
    if (!profissionalSelecionado) {
      Alert.alert('Atenção', 'Selecione um profissional.');
      return;
    }
    if (!dataSelecionada || !horarioSelecionado) {
      Alert.alert('Atenção', 'Escolha uma data e um horário disponível.');
      return;
    }

    setSalvando(true);
    try {
      const [snapAgend, snapBloq] = await Promise.all([
        getDocs(
          query(
            collection(db, 'agendamentos'),
            where('data', '==', dataSelecionada),
            where('horario', '==', horarioSelecionado)
          )
        ),
        getDocs(
          query(
            collection(db, 'bloqueios_profissional'),
            where('idProfissional', '==', profissionalSelecionado.id),
            where('data', '==', dataSelecionada)
          )
        ),
      ]);

      const bloqueadoNoServidor = snapBloq.docs.some((d) => {
        const dados = d.data();
        return (
          dados.horario === MARCA_DIA_INTEIRO ||
          dados.diaInteiro === true ||
          dados.horario === horarioSelecionado
        );
      });

      const ocupadoNoServidor = snapAgend.docs.some((d) => {
        const dados = d.data();
        const status = String(dados.status || '').toLowerCase();
        if (status === 'cancelado') return false;
        return (
          dados.profissionalId === profissionalSelecionado.id ||
          dados.idProfissional === profissionalSelecionado.id ||
          dados.profissionalNome === profissionalSelecionado.nome
        );
      });

      if (bloqueadoNoServidor || ocupadoNoServidor) {
        Alert.alert(
          'Horário indisponível',
          bloqueadoNoServidor
            ? 'Este dia ou horário foi bloqueado pela profissional. Escolha outra opção.'
            : 'Este horário já foi reservado. Escolha outro horário disponível.'
        );
        return;
      }

      const nomeCliente =
        usuarioAtual.displayName ||
        (usuarioAtual.email ? usuarioAtual.email.split('@')[0] : 'Cliente');

      const quantidadeCriacoes = ehPacote ? totalSessoesPacote : 1;

      for (let i = 0; i < quantidadeCriacoes; i += 1) {
        const dataSessao = adicionarSemanas(dataSelecionada, i);
        const tituloSessao =
          ehPacote && quantidadeCriacoes > 1
            ? `${resumoItem.titulo} (Sessão ${i + 1}/${quantidadeCriacoes} - 1x/semana)`
            : resumoItem.titulo;

        await addDoc(collection(db, 'agendamentos'), {
          clienteId: usuarioAtual.uid,
          idCliente: usuarioAtual.uid,
          clienteNome: nomeCliente,
          clienteEmail: usuarioAtual.email || '',
          profissionalId: profissionalSelecionado.id,
          idProfissional: profissionalSelecionado.id,
          profissionalNome: profissionalSelecionado.nome,
          servicoNome: tituloSessao,
          nomeServico: tituloSessao,
          pacoteId: ehPacote ? params?.pacoteId || null : null,
          sessaoNumero: ehPacote ? i + 1 : 1,
          totalSessoes: quantidadeCriacoes,
          data: dataSessao.iso,
          dataAgendamento: dataSessao.iso,
          dataFormatada: dataSessao.formatada,
          horario: horarioSelecionado,
          preco: resumoItem.valorPorSessao,
          valorTotal: resumoItem.precoTotal,
          status: 'confirmado',
          criadoEm: serverTimestamp(),
        });
      }

      const dataBaseFmt = adicionarSemanas(dataSelecionada, 0).formatada;
      await dispararNotificacaoLocal({
        titulo: 'Agendamento Confirmado',
        mensagem: `${resumoItem.titulo} em ${dataBaseFmt} às ${horarioSelecionado} com ${profissionalSelecionado.nome}.`,
      });

      Alert.alert(
        'Agendamento Confirmado',
        quantidadeCriacoes > 1
          ? `${quantidadeCriacoes} sessões semanais agendadas a partir de ${dataBaseFmt} às ${horarioSelecionado}.`
          : `Seu horário foi reservado para ${dataBaseFmt} às ${horarioSelecionado}.`,
        [
          {
            text: 'Ver Meus Agendamentos',
            onPress: () => router.replace('/(cliente)/agenda'),
          },
        ]
      );
    } catch (error) {
      console.error('Erro ao salvar agendamento:', error);
      Alert.alert('Erro', 'Não foi possível concluir o agendamento.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      {carregandoDados ? (
        <ActivityIndicator
          size="large"
          color={tema.accent}
          accessibilityLabel="Carregando opções de agendamento"
          style={{ marginTop: 40 }}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: 110 + tema.espacoExtra, gap: 18 + tema.espacoExtra },
          ]}
        >
          <View
            style={[
              styles.card,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[
                styles.secaoTitulo,
                { color: tema.accent, fontSize: tema.fontSize(14) },
              ]}
            >
              Resumo da Seleção
            </Text>

            <Text
              style={[
                styles.resumoTitulo,
                { color: tema.textPrimary, fontSize: tema.fontSize(16) },
              ]}
            >
              {resumoItem.titulo}
            </Text>

            {!config.modoCalmo && (
              <Text
                style={[
                  styles.resumoSub,
                  { color: tema.textSecondary, fontSize: tema.fontSize(13) },
                ]}
              >
                {resumoItem.subtitulo}
              </Text>
            )}

            <View style={[styles.linhaTotal, { borderTopColor: tema.borderSubtle }]}>
              <Text
                style={[
                  styles.labelTotal,
                  { color: tema.textSecondary, fontSize: tema.fontSize(13) },
                ]}
              >
                Valor total
              </Text>
              <Text
                style={[
                  styles.valorTotal,
                  { color: tema.accent, fontSize: tema.fontSize(17) },
                ]}
              >
                {formatarMoeda(resumoItem.precoTotal)}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[
                styles.secaoTitulo,
                { color: tema.accent, fontSize: tema.fontSize(14), marginBottom: 10 },
              ]}
            >
              Escolha o Profissional
            </Text>

            <View style={{ gap: 10 + tema.espacoExtra }}>
              {profissionais.map((prof) => {
                const selecionada = profissionalSelecionado?.id === prof.id;
                return (
                  <TouchableOpacity
                    key={prof.id}
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityLabel={`Profissional ${prof.nome}, ${prof.especialidade}`}
                    accessibilityState={{ selected: selecionada }}
                    onPress={() => setProfissionalSelecionado(prof)}
                    style={[
                      styles.profCard,
                      {
                        backgroundColor: selecionada ? tema.accentSoft : tema.bgElevated,
                        borderColor: selecionada
                          ? tema.accent
                          : config.altoContraste
                            ? tema.accentBorder
                            : tema.borderSubtle,
                        minHeight: tema.minTouchHeight,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.profNome,
                          { color: tema.textPrimary, fontSize: tema.fontSize(15) },
                        ]}
                      >
                        {prof.nome}
                      </Text>
                      {!config.modoCalmo && (
                        <Text
                          style={[
                            styles.profEsp,
                            { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                          ]}
                        >
                          {prof.especialidade}
                        </Text>
                      )}
                    </View>
                    <Ionicons
                      name={selecionada ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={selecionada ? tema.accent : tema.textMuted}
                      accessible={false}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[
                styles.secaoTitulo,
                { color: tema.accent, fontSize: tema.fontSize(14), marginBottom: 10 },
              ]}
            >
              {totalSessoesPacote > 1 ? 'Data da 1ª Sessão' : 'Escolha a Data'}
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 + tema.espacoExtra }}
            >
              {diasDisponiveis.map((dia) => {
                const ativa = dataSelecionada === dia.iso;
                return (
                  <TouchableOpacity
                    key={dia.iso}
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityLabel={`${dia.diaSemana}, ${dia.formatada}`}
                    accessibilityState={{ selected: ativa }}
                    onPress={() => setDataSelecionada(dia.iso)}
                    style={[
                      styles.diaChip,
                      {
                        backgroundColor: ativa ? tema.accent : tema.bgElevated,
                        borderColor: ativa
                          ? tema.accent
                          : config.altoContraste
                            ? tema.accentBorder
                            : tema.borderSubtle,
                        minWidth: 74,
                        minHeight: tema.minTouchHeight + 12,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.diaSemana,
                        {
                          color: ativa ? tema.textOnAccent : tema.textSecondary,
                          fontSize: tema.fontSize(11),
                        },
                      ]}
                    >
                      {dia.diaSemana}
                    </Text>
                    <Text
                      style={[
                        styles.diaMes,
                        {
                          color: ativa ? tema.textOnAccent : tema.textPrimary,
                          fontSize: tema.fontSize(13),
                        },
                      ]}
                    >
                      {dia.diaMes}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[
                styles.secaoTitulo,
                { color: tema.accent, fontSize: tema.fontSize(14), marginBottom: 10 },
              ]}
            >
              Escolha o Horário
            </Text>

            {diaInteiroBloqueado && (
              <Text
                style={[
                  styles.avisoBloqueio,
                  { color: tema.danger, fontSize: tema.fontSize(12) },
                ]}
              >
                Esta profissional bloqueou o dia inteiro para atendimento.
              </Text>
            )}

            <View style={styles.horariosGrid}>
              {HORARIOS_DISPONIVEIS.map((hora) => {
                const ocupado = horariosOcupados.includes(hora);
                const bloqueado = diaInteiroBloqueado || horariosBloqueados.includes(hora);
                const indisponivel = ocupado || bloqueado;
                const ativa = horarioSelecionado === hora && !indisponivel;

                return (
                  <TouchableOpacity
                    key={hora}
                    disabled={indisponivel}
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityLabel={`Horário ${hora}${bloqueado ? ', bloqueado' : ocupado ? ', indisponível' : ''}`}
                    accessibilityState={{ selected: ativa, disabled: indisponivel }}
                    onPress={() => setHorarioSelecionado(hora)}
                    style={[
                      styles.horaChip,
                      {
                        backgroundColor: indisponivel
                          ? tema.bgPrimary
                          : ativa
                            ? tema.accent
                            : tema.bgElevated,
                        borderColor: ativa
                          ? tema.accent
                          : indisponivel
                            ? tema.danger
                            : config.altoContraste
                              ? tema.accentBorder
                              : tema.borderSubtle,
                        opacity: indisponivel ? 0.45 : 1,
                        minHeight: tema.minTouchHeight,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.horaTexto,
                        {
                          color: ativa
                            ? tema.textOnAccent
                            : indisponivel
                              ? tema.danger
                              : tema.textPrimary,
                          fontSize: tema.fontSize(13),
                        },
                      ]}
                    >
                      {hora}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <TouchableOpacity
            disabled={salvando || !horarioSelecionado}
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Confirmar Agendamento"
            onPress={confirmarAgendamento}
            style={[
              styles.btnConfirmar,
              {
                backgroundColor: tema.accent,
                minHeight: tema.minTouchHeight + 4,
                opacity: salvando || !horarioSelecionado ? 0.7 : 1,
              },
            ]}
          >
            {salvando ? (
              <ActivityIndicator color={tema.textOnAccent} />
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={20}
                  color={tema.textOnAccent}
                  accessible={false}
                />
                <Text
                  style={[
                    styles.btnConfirmarTexto,
                    { color: tema.textOnAccent, fontSize: tema.fontSize(15) },
                  ]}
                >
                  Confirmar Agendamento
                </Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  card: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
  },
  secaoTitulo: {
    fontWeight: 'bold',
  },
  resumoTitulo: {
    fontWeight: 'bold',
    marginTop: 8,
  },
  resumoSub: {
    marginTop: 4,
    lineHeight: 18,
  },
  linhaTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  labelTotal: {
    fontWeight: '600',
  },
  valorTotal: {
    fontWeight: 'bold',
  },
  profCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  profNome: {
    fontWeight: 'bold',
  },
  profEsp: {
    marginTop: 2,
  },
  diaChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  diaSemana: {
    fontWeight: '600',
  },
  diaMes: {
    fontWeight: 'bold',
  },
  avisoBloqueio: {
    fontWeight: '600',
    marginBottom: 10,
  },
  horariosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  horaChip: {
    width: '31%',
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  horaTexto: {
    fontWeight: 'bold',
  },
  btnConfirmar: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnConfirmarTexto: {
    fontWeight: 'bold',
  },
});