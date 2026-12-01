import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

function formatarMoedaInput(valor) {
  const apenasNumeros = String(valor || '').replace(/\D/g, '');
  const numero = Number(apenasNumeros) / 100;
  return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarNumeroParaMoeda(valorNumerico) {
  const centavos = Math.round(Number(valorNumerico || 0) * 100);
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function TelaCatalogoEquipeAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  const [abaAtiva, setAbaAtiva] = useState('profissionais');
  const [busca, setBusca] = useState('');
  const [servicos, setServicos] = useState([]);
  const [profissionais, setProfissionais] = useState([]);
  const [carregando, setCarregando] = useState(true);

  const [inputsComissao, setInputsComissao] = useState({});
  const [salvandoId, setSalvandoId] = useState(null);

  const [modalServicoVisivel, setModalServicoVisivel] = useState(false);
  const [servicoEditando, setServicoEditando] = useState(null);
  const [nomeServico, setNomeServico] = useState('');
  const [categoriaServico, setCategoriaServico] = useState('');
  const [duracaoServico, setDuracaoServico] = useState('');
  const [valorServicoFormatado, setValorServicoFormatado] = useState('');
  const [salvandoServico, setSalvandoServico] = useState(false);

  const [profSimulador, setProfSimulador] = useState(null);
  const [valorSimulacao, setValorSimulacao] = useState('100,00');
  const [percentualSimulacao, setPercentualSimulacao] = useState('');

  useEffect(() => {
    let unsubServicos = null;
    let unsubUsuarios = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubServicos) {
        unsubServicos();
        unsubServicos = null;
      }
      if (unsubUsuarios) {
        unsubUsuarios();
        unsubUsuarios = null;
      }

      if (!user) {
        setServicos([]);
        setProfissionais([]);
        setCarregando(false);
        return;
      }

      setCarregando(true);

      unsubServicos = onSnapshot(
        collection(db, 'servicos'),
        (snapshot) => {
          const lista = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          lista.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
          setServicos(lista);
          setCarregando(false);
        },
        (erro) => {
          if (erro.code !== 'permission-denied') {
            console.error('Erro ao buscar serviços:', erro);
          }
          setCarregando(false);
        }
      );

      unsubUsuarios = onSnapshot(
        collection(db, 'usuarios'),
        (snapshot) => {
          const listaProf = [];
          snapshot.forEach((docSnap) => {
            const dados = docSnap.data();
            if (dados.nivelAcesso === 'profissional') {
              listaProf.push({
                id: docSnap.id,
                nome: dados.nome || dados.email || 'Profissional',
                email: dados.email || '',
                especialidade: dados.especialidade || 'Geral',
                comissaoPadrao: Number(dados.comissaoPadrao ?? dados.comissao ?? 0),
              });
            }
          });
          listaProf.sort((a, b) => a.nome.localeCompare(b.nome));
          setProfissionais(listaProf);
          setCarregando(false);
        },
        (erro) => {
          if (erro.code !== 'permission-denied') {
            console.error('Erro ao buscar profissionais:', erro);
          }
          setCarregando(false);
        }
      );
    });

    return () => {
      if (unsubServicos) unsubServicos();
      if (unsubUsuarios) unsubUsuarios();
      unsubAuth();
    };
  }, []);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  function abrirModalNovoServico() {
    setServicoEditando(null);
    setNomeServico('');
    setCategoriaServico('');
    setDuracaoServico('');
    setValorServicoFormatado('');
    setModalServicoVisivel(true);
  }

  function abrirModalEditarServico(servico) {
    setServicoEditando(servico);
    setNomeServico(servico.nome || '');
    setCategoriaServico(servico.categoria || '');
    setDuracaoServico(servico.duracao ? String(servico.duracao) : '');
    setValorServicoFormatado(formatarNumeroParaMoeda(servico.preco ?? servico.valor ?? 0));
    setModalServicoVisivel(true);
  }

  function fecharModalServico() {
    setModalServicoVisivel(false);
    setServicoEditando(null);
    setNomeServico('');
    setCategoriaServico('');
    setDuracaoServico('');
    setValorServicoFormatado('');
  }

  async function salvarServico() {
    const valorNum = Number(valorServicoFormatado.replace(/[^\d]/g, '')) / 100;
    const duracaoNum = Number(String(duracaoServico || '0').replace(/\D/g, ''));

    if (!nomeServico.trim()) {
      Alert.alert('Nome obrigatório', 'Informe o nome do serviço.');
      return;
    }
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }

    setSalvandoServico(true);
    try {
      const payload = {
        nome: nomeServico.trim(),
        categoria: categoriaServico.trim(),
        duracao: duracaoNum > 0 ? duracaoNum : null,
        preco: valorNum,
        valor: valorNum,
      };

      if (servicoEditando) {
        await updateDoc(doc(db, 'servicos', servicoEditando.id), {
          ...payload,
          atualizadoEm: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, 'servicos'), {
          ...payload,
          criadoEm: serverTimestamp(),
        });
      }

      fecharModalServico();
    } catch (error) {
      console.error('Erro ao guardar serviço:', error);
      Alert.alert('Erro', 'Não foi possível guardar o serviço.');
    } finally {
      setSalvandoServico(false);
    }
  }

  async function atualizarComissaoProfissional(prof) {
    const bruto = String(inputsComissao[prof.id] ?? '').replace(',', '.').replace(/[^\d.]/g, '');
    const novaComissao = Number(bruto);

    if (!bruto || !Number.isFinite(novaComissao) || novaComissao < 0 || novaComissao > 100) {
      Alert.alert('Percentual inválido', 'Informe uma comissão entre 0% e 100%.');
      return;
    }

    setSalvandoId(prof.id);
    try {
      await updateDoc(doc(db, 'usuarios', prof.id), {
        comissaoPadrao: novaComissao,
        comissao: novaComissao,
        atualizadoEm: serverTimestamp(),
      });
      setInputsComissao((prev) => ({ ...prev, [prof.id]: '' }));
      Alert.alert('Comissão atualizada', `${prof.nome} agora tem ${novaComissao}% de comissão padrão.`);
    } catch (error) {
      console.error('Erro ao atualizar comissão:', error);
      Alert.alert('Erro', 'Não foi possível atualizar a comissão.');
    } finally {
      setSalvandoId(null);
    }
  }

  function abrirSimulador(prof) {
    setProfSimulador(prof);
    setValorSimulacao('100,00');
    setPercentualSimulacao(String(prof.comissaoPadrao ?? 0));
  }

  const calculoSimulacao = useMemo(() => {
    const valorBruto = Number(String(valorSimulacao || '0').replace(',', '.').replace(/[^\d.]/g, ''));
    const pct = Number(String(percentualSimulacao || '0').replace(',', '.').replace(/[^\d.]/g, ''));
    const valorValido = Number.isFinite(valorBruto) && valorBruto >= 0 ? valorBruto : 0;
    const pctValido = Number.isFinite(pct) && pct >= 0 ? pct : 0;
    const valorProfissional = (valorValido * pctValido) / 100;
    const valorEstudio = valorValido - valorProfissional;

    return {
      valorProfissional,
      valorEstudio,
    };
  }, [valorSimulacao, percentualSimulacao]);

  const itensFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (abaAtiva === 'servicos') {
      return servicos.filter((item) => {
        if (!termo) return true;
        return (
          (item.nome || '').toLowerCase().includes(termo) ||
          (item.categoria || '').toLowerCase().includes(termo)
        );
      });
    }

    return profissionais.filter((prof) => {
      if (!termo) return true;
      return (
        (prof.nome || '').toLowerCase().includes(termo) ||
        (prof.email || '').toLowerCase().includes(termo) ||
        (prof.especialidade || '').toLowerCase().includes(termo)
      );
    });
  }, [abaAtiva, busca, servicos, profissionais]);

  const bordaPadrao = config.altoContraste ? tema.accentBorder : tema.borderSubtle;

  return (
    <SafeAreaView style={[styles.tela, { backgroundColor: tema.bgPrimary }]}>
      <StatusBar barStyle="light-content" backgroundColor={tema.bgPrimary} translucent />

      <View style={styles.header}>
        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Abrir menu lateral"
          style={[
            styles.menuButton,
            {
              minWidth: tema.minTouchHeight,
              minHeight: tema.minTouchHeight,
            },
          ]}
          onPress={abrirMenuLateral}
        >
          <Ionicons name="menu" size={24} color={tema.accent} accessible={false} />
        </TouchableOpacity>
        <Text
          accessibilityRole="header"
          style={[styles.tituloTopo, { color: tema.textPrimary, fontSize: tema.fontSize(20) }]}
        >
          Catálogo e Equipe
        </Text>

        {abaAtiva === 'servicos' && (
          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Adicionar novo serviço"
            style={[
              styles.addServicoBtn,
              {
                backgroundColor: tema.accent,
                minWidth: Math.max(40, tema.minTouchHeight),
                minHeight: Math.max(40, tema.minTouchHeight),
              },
            ]}
            onPress={abrirModalNovoServico}
          >
            <Ionicons name="add" size={22} color={tema.textOnAccent} accessible={false} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.abasRow}>
        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="tab"
          accessibilityState={{ selected: abaAtiva === 'servicos' }}
          style={[
            styles.abaBtn,
            {
              backgroundColor: abaAtiva === 'servicos' ? tema.accent : tema.bgSurface,
              borderColor: abaAtiva === 'servicos' ? tema.accent : bordaPadrao,
              minHeight: Math.max(44, tema.minTouchHeight),
            },
          ]}
          onPress={() => setAbaAtiva('servicos')}
        >
          <Ionicons
            name="sparkles-outline"
            size={17}
            color={abaAtiva === 'servicos' ? tema.textOnAccent : tema.textPrimary}
            accessible={false}
          />
          <Text
            style={{
              color: abaAtiva === 'servicos' ? tema.textOnAccent : tema.textPrimary,
              fontWeight: '700',
              fontSize: tema.fontSize(13),
            }}
          >
            Serviços ({servicos.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="tab"
          accessibilityState={{ selected: abaAtiva === 'profissionais' }}
          style={[
            styles.abaBtn,
            {
              backgroundColor: abaAtiva === 'profissionais' ? tema.accent : tema.bgSurface,
              borderColor: abaAtiva === 'profissionais' ? tema.accent : bordaPadrao,
              minHeight: Math.max(44, tema.minTouchHeight),
            },
          ]}
          onPress={() => setAbaAtiva('profissionais')}
        >
          <Ionicons
            name="people-outline"
            size={17}
            color={abaAtiva === 'profissionais' ? tema.textOnAccent : tema.textPrimary}
            accessible={false}
          />
          <Text
            style={{
              color: abaAtiva === 'profissionais' ? tema.textOnAccent : tema.textPrimary,
              fontWeight: '700',
              fontSize: tema.fontSize(13),
            }}
          >
            Profissionais ({profissionais.length})
          </Text>
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.buscaBox,
          {
            backgroundColor: tema.bgSurface,
            borderColor: bordaPadrao,
            minHeight: Math.max(46, tema.minTouchHeight),
          },
        ]}
      >
        <Ionicons name="search-outline" size={18} color={tema.textMuted} accessible={false} />
        <TextInput
          style={[
            styles.buscaInput,
            { color: tema.textPrimary, fontSize: tema.fontSize(14) },
          ]}
          placeholder={
            abaAtiva === 'servicos'
              ? 'Buscar serviço ou categoria...'
              : 'Buscar profissional ou especialidade...'
          }
          placeholderTextColor={tema.textMuted}
          value={busca}
          onChangeText={setBusca}
        />
        {Boolean(busca) && (
          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            onPress={() => setBusca('')}
          >
            <Ionicons name="close-circle" size={18} color={tema.textMuted} accessible={false} />
          </TouchableOpacity>
        )}
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={itensFiltrados}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 92 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <View style={styles.vazioBox}>
              <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
                Nenhum registro encontrado.
              </Text>
              {abaAtiva === 'servicos' && (
                <TouchableOpacity
                  hitSlop={tema.hitSlopPadrao}
                  accessibilityRole="button"
                  style={[
                    styles.vazioAddBtn,
                    { backgroundColor: tema.accent, minHeight: Math.max(42, tema.minTouchHeight) },
                  ]}
                  onPress={abrirModalNovoServico}
                >
                  <Text style={{ color: tema.textOnAccent, fontWeight: '700', fontSize: tema.fontSize(13) }}>
                    Adicionar Serviço
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => {
            if (abaAtiva === 'servicos') {
              const precoNum = Number(item.preco ?? item.valor ?? 0);
              return (
                <View style={[styles.servicoCard, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(15) }]}>
                      {item.nome || 'Serviço'}
                    </Text>
                    <Text style={[styles.cardSub, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
                      {item.categoria || 'Catálogo'} {item.duracao ? `• ${item.duracao} min` : ''}
                    </Text>
                  </View>

                  <Text style={{ color: tema.accent, fontWeight: 'bold', fontSize: tema.fontSize(15) }}>
                    R$ {precoNum.toFixed(2).replace('.', ',')}
                  </Text>

                  <TouchableOpacity
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar serviço ${item.nome || ''}`}
                    style={[
                      styles.editarServicoBtn,
                      {
                        backgroundColor: tema.bgElevated,
                        borderColor: bordaPadrao,
                        minWidth: Math.max(38, tema.minTouchHeight),
                        minHeight: Math.max(38, tema.minTouchHeight),
                      },
                    ]}
                    onPress={() => abrirModalEditarServico(item)}
                  >
                    <Ionicons name="create-outline" size={18} color={tema.accent} accessible={false} />
                  </TouchableOpacity>
                </View>
              );
            }

            const valorDigitado = inputsComissao[item.id] ?? '';
            const estaSalvando = salvandoId === item.id;

            return (
              <View style={[styles.profCard, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
                <View style={styles.profTopo}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}>
                      {item.nome}
                    </Text>
                    {Boolean(item.email) && (
                      <Text style={[styles.cardSub, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
                        {item.email}
                      </Text>
                    )}
                  </View>

                  <TouchableOpacity
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityLabel={`Simular comissão de ${item.nome}`}
                    style={[
                      styles.simularBtn,
                      {
                        backgroundColor: tema.bgElevated,
                        borderColor: bordaPadrao,
                        minHeight: Math.max(38, tema.minTouchHeight),
                      },
                    ]}
                    onPress={() => abrirSimulador(item)}
                  >
                    <Ionicons name="calculator-outline" size={16} color={tema.accent} accessible={false} />
                    <Text style={{ color: tema.textPrimary, fontWeight: '700', fontSize: tema.fontSize(12) }}>
                      Simular
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.comissaoAtualTxt, { color: tema.accent, fontSize: tema.fontSize(13) }]}>
                  Comissão Padrão: {item.comissaoPadrao}%
                </Text>

                <View style={styles.comissaoFormRow}>
                  <TextInput
                    style={[
                      styles.inputComissao,
                      {
                        backgroundColor: tema.bgElevated,
                        color: tema.textPrimary,
                        borderColor: bordaPadrao,
                        fontSize: tema.fontSize(14),
                        minHeight: Math.max(44, tema.minTouchHeight),
                      },
                    ]}
                    placeholder="Nova % Comissão"
                    placeholderTextColor={tema.textMuted}
                    keyboardType="numeric"
                    value={valorDigitado}
                    onChangeText={(txt) =>
                      setInputsComissao((prev) => ({ ...prev, [item.id]: txt }))
                    }
                  />

                  <TouchableOpacity
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    disabled={estaSalvando}
                    style={[
                      styles.atualizarBtn,
                      {
                        backgroundColor: tema.accent,
                        minHeight: Math.max(44, tema.minTouchHeight),
                        opacity: estaSalvando ? 0.7 : 1,
                      },
                    ]}
                    onPress={() => atualizarComissaoProfissional(item)}
                  >
                    {estaSalvando ? (
                      <ActivityIndicator size="small" color={tema.textOnAccent} />
                    ) : (
                      <Text style={{ color: tema.textOnAccent, fontWeight: '700', fontSize: tema.fontSize(13) }}>
                        Atualizar
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Modal Adicionar / Editar Serviço */}
      <Modal
        visible={modalServicoVisivel}
        animationType="slide"
        transparent
        accessibilityViewIsModal
        onRequestClose={fecharModalServico}
      >
        <View style={styles.modalFundo}>
          <View style={[styles.modalCard, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
            <Text style={[styles.modalTitulo, { color: tema.accent, fontSize: tema.fontSize(18) }]}>
              {servicoEditando ? 'Editar Serviço' : 'Novo Serviço'}
            </Text>

            <Text style={[styles.labelModal, { color: tema.textPrimary, fontSize: tema.fontSize(12) }]}>
              Nome do serviço
            </Text>
            <TextInput
              style={[
                styles.inputModal,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: bordaPadrao,
                  fontSize: tema.fontSize(15),
                  minHeight: Math.max(44, tema.minTouchHeight),
                },
              ]}
              placeholder="Nome do serviço"
              placeholderTextColor={tema.textMuted}
              value={nomeServico}
              onChangeText={setNomeServico}
            />

            <Text style={[styles.labelModal, { color: tema.textPrimary, fontSize: tema.fontSize(12) }]}>
              Categoria
            </Text>
            <TextInput
              style={[
                styles.inputModal,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: bordaPadrao,
                  fontSize: tema.fontSize(14),
                  minHeight: Math.max(44, tema.minTouchHeight),
                },
              ]}
              placeholder="Ex.: Mãos, Pés, Alongamento"
              placeholderTextColor={tema.textMuted}
              value={categoriaServico}
              onChangeText={setCategoriaServico}
            />

            <Text style={[styles.labelModal, { color: tema.textPrimary, fontSize: tema.fontSize(12) }]}>
              Duração (minutos)
            </Text>
            <TextInput
              style={[
                styles.inputModal,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: bordaPadrao,
                  fontSize: tema.fontSize(14),
                  minHeight: Math.max(44, tema.minTouchHeight),
                },
              ]}
              placeholder="Ex.: 45"
              placeholderTextColor={tema.textMuted}
              keyboardType="numeric"
              value={duracaoServico}
              onChangeText={setDuracaoServico}
            />

            <Text style={[styles.labelModal, { color: tema.textPrimary, fontSize: tema.fontSize(12) }]}>
              Valor (R$)
            </Text>
            <TextInput
              style={[
                styles.inputModal,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: bordaPadrao,
                  fontSize: tema.fontSize(15),
                  minHeight: Math.max(44, tema.minTouchHeight),
                },
              ]}
              placeholder="R$ 0,00"
              placeholderTextColor={tema.textMuted}
              keyboardType="numeric"
              value={valorServicoFormatado}
              onChangeText={(txt) => setValorServicoFormatado(formatarMoedaInput(txt))}
            />

            <View style={styles.modalAcoesRow}>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.btnCancelarModal,
                  { backgroundColor: tema.bgElevated, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={fecharModalServico}
                disabled={salvandoServico}
              >
                <Text style={{ color: tema.textPrimary, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                  Cancelar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.btnSalvarModal,
                  { backgroundColor: tema.accent, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={salvarServico}
                disabled={salvandoServico}
              >
                {salvandoServico ? (
                  <ActivityIndicator size="small" color={tema.textOnAccent} />
                ) : (
                  <Text style={{ color: tema.textOnAccent, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                    {servicoEditando ? 'Salvar' : 'Adicionar'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Simulador de Comissão */}
      <Modal
        visible={Boolean(profSimulador)}
        animationType="fade"
        transparent
        accessibilityViewIsModal
        onRequestClose={() => setProfSimulador(null)}
      >
        <View style={styles.modalFundo}>
          <View style={[styles.modalCard, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
            <Text style={[styles.modalTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(18) }]}>
              Simular Comissão
            </Text>
            {profSimulador && (
              <Text style={[styles.modalSub, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
                {profSimulador.nome}
              </Text>
            )}

            <Text style={[styles.labelModal, { color: tema.textPrimary, fontSize: tema.fontSize(12) }]}>
              Valor do atendimento / serviço (R$)
            </Text>
            <TextInput
              style={[
                styles.inputModal,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: bordaPadrao,
                  fontSize: tema.fontSize(15),
                  minHeight: Math.max(44, tema.minTouchHeight),
                },
              ]}
              placeholder="100,00"
              placeholderTextColor={tema.textMuted}
              keyboardType="numeric"
              value={valorSimulacao}
              onChangeText={setValorSimulacao}
            />

            <Text style={[styles.labelModal, { color: tema.textPrimary, fontSize: tema.fontSize(12) }]}>
              Percentual (%)
            </Text>
            <TextInput
              style={[
                styles.inputModal,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: bordaPadrao,
                  fontSize: tema.fontSize(15),
                  minHeight: Math.max(44, tema.minTouchHeight),
                },
              ]}
              placeholder="0"
              placeholderTextColor={tema.textMuted}
              keyboardType="numeric"
              value={percentualSimulacao}
              onChangeText={setPercentualSimulacao}
            />

            <View style={[styles.resultadoBox, { backgroundColor: tema.bgElevated, borderColor: bordaPadrao }]}>
              <View style={styles.resultadoLinha}>
                <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(13) }}>
                  Repasse à profissional:
                </Text>
                <Text style={{ color: tema.accent, fontWeight: 'bold', fontSize: tema.fontSize(16) }}>
                  R$ {calculoSimulacao.valorProfissional.toFixed(2).replace('.', ',')}
                </Text>
              </View>
              <View style={styles.resultadoLinha}>
                <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(13) }}>
                  Parcela da esmalteria:
                </Text>
                <Text style={{ color: tema.textPrimary, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                  R$ {calculoSimulacao.valorEstudio.toFixed(2).replace('.', ',')}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              style={[
                styles.fecharModalBtn,
                { backgroundColor: tema.accent, minHeight: Math.max(44, tema.minTouchHeight) },
              ]}
              onPress={() => setProfSimulador(null)}
            >
              <Text style={{ color: tema.textOnAccent, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                Fechar
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 18 },
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 10 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  tituloTopo: { flex: 1, fontWeight: 'bold', letterSpacing: 0.3, marginLeft: 10 },
  addServicoBtn: {
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  abasRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  abaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  buscaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  buscaInput: { flex: 1, paddingVertical: 10 },
  lista: {},
  vazioBox: { alignItems: 'center', marginTop: 32, gap: 14 },
  vazioTexto: { textAlign: 'center' },
  vazioAddBtn: {
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  servicoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  editarServicoBtn: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
  },
  profTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitulo: { fontWeight: 'bold' },
  cardSub: { marginTop: 2 },
  simularBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  comissaoAtualTxt: { fontWeight: '700' },
  comissaoFormRow: { flexDirection: 'row', gap: 10 },
  inputComissao: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  atualizarBtn: {
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
  },
  modalTitulo: { fontWeight: 'bold', textAlign: 'center', marginBottom: 6 },
  modalSub: { textAlign: 'center', marginTop: 2, marginBottom: 14 },
  labelModal: { fontWeight: '700', marginBottom: 6, marginTop: 4 },
  inputModal: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
  },
  modalAcoesRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  btnCancelarModal: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSalvarModal: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultadoBox: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    marginTop: 4,
  },
  resultadoLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fecharModalBtn: {
    marginTop: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});