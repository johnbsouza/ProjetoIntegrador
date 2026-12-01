import { Ionicons } from '@expo/vector-icons';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    serverTimestamp,
    updateDoc,
    where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const HORARIOS_DISPONIVEIS = ['09:00', '10:30', '13:00', '14:30', '16:00', '17:30'];
const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MARCA_DIA_INTEIRO = 'DIA_INTEIRO';

function gerarDias(quantidade = 10) {
  const lista = [];
  const base = new Date();
  for (let i = 0; i < quantidade; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    lista.push({
      iso: `${yyyy}-${mm}-${dd}`,
      diaSemana: DIAS_SEMANA[dt.getDay()],
      diaNumero: dd,
      formatada: `${dd}/${mm}/${yyyy}`,
    });
  }
  return lista;
}

async function dispararAlertaNotifee(titulo, corpo) {
  try {
    const notifeeModule = await import('@notifee/react-native');
    const notifee = notifeeModule.default;
    await notifee.requestPermission();
    const channelId = await notifee.createChannel({
      id: 'lirium-profissional',
      name: 'Alertas da Profissional',
    });
    await notifee.displayNotification({
      title: titulo,
      body: corpo,
      android: {
        channelId,
        pressAction: { id: 'default' },
      },
    });
  } catch {
    Alert.alert(titulo, corpo);
  }
}

export default function DisponibilidadeProfissionalScreen() {
  const { tema, config } = useAcessibilidade();
  const usuarioAtual = auth.currentUser;

  const dias = useMemo(() => gerarDias(10), []);
  const [diaSelecionado, setDiaSelecionado] = useState(() => dias[0]);
  const [bloqueios, setBloqueios] = useState([]);
  const [alertasAtivos, setAlertasAtivos] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [salvandoHora, setSalvandoHora] = useState(null);
  const [salvandoDia, setSalvandoDia] = useState(false);

  useEffect(() => {
    if (!usuarioAtual?.uid) {
      setCarregando(false);
      return;
    }

    const unsubUser = onSnapshot(
      doc(db, 'usuarios', usuarioAtual.uid),
      (snap) => {
        if (snap.exists() && typeof snap.data()?.alertasProfissional === 'boolean') {
          setAlertasAtivos(snap.data().alertasProfissional);
        }
      },
      () => {}
    );

    const qBloqueios = query(
      collection(db, 'bloqueios_profissional'),
      where('idProfissional', '==', usuarioAtual.uid)
    );

    const unsubBloqueios = onSnapshot(
      qBloqueios,
      (snapshot) => {
        const lista = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setBloqueios(lista);
        setCarregando(false);
      },
      (error) => {
        console.error('Erro ao carregar bloqueios:', error);
        setCarregando(false);
      }
    );

    return () => {
      unsubUser();
      unsubBloqueios();
    };
  }, [usuarioAtual?.uid]);

  const bloqueiosDoDia = useMemo(() => {
    if (!diaSelecionado) return { mapa: new Map(), diaInteiroId: null };
    const mapa = new Map();
    let diaInteiroId = null;

    bloqueios.forEach((b) => {
      if (b.data === diaSelecionado.iso) {
        if (b.horario === MARCA_DIA_INTEIRO || b.diaInteiro === true) {
          diaInteiroId = b.id;
        } else if (b.horario) {
          mapa.set(b.horario, b.id);
        }
      }
    });

    return { mapa, diaInteiroId };
  }, [bloqueios, diaSelecionado]);

  const diaInteiroBloqueado = Boolean(bloqueiosDoDia.diaInteiroId);

  async function alternarBloqueioDiaInteiro() {
    if (!usuarioAtual?.uid || !diaSelecionado) return;
    setSalvandoDia(true);

    try {
      if (bloqueiosDoDia.diaInteiroId) {
        await deleteDoc(doc(db, 'bloqueios_profissional', bloqueiosDoDia.diaInteiroId));
        if (alertasAtivos) {
          await dispararAlertaNotifee(
            'Dia liberado',
            `O dia ${diaSelecionado.formatada} voltou a ficar disponível.`
          );
        }
      } else {
        await addDoc(collection(db, 'bloqueios_profissional'), {
          idProfissional: usuarioAtual.uid,
          data: diaSelecionado.iso,
          horario: MARCA_DIA_INTEIRO,
          diaInteiro: true,
          motivo: 'Dia bloqueado / Folga',
          criadoEm: serverTimestamp(),
        });
        if (alertasAtivos) {
          await dispararAlertaNotifee(
            'Dia bloqueado',
            `O dia ${diaSelecionado.formatada} inteiro foi marcado como bloqueado.`
          );
        }
      }
    } catch (error) {
      console.error('Erro ao alternar bloqueio do dia:', error);
      Alert.alert('Erro', 'Não foi possível atualizar o bloqueio do dia.');
    } finally {
      setSalvandoDia(false);
    }
  }

  async function alternarBloqueioHorario(horario) {
    if (!usuarioAtual?.uid || !diaSelecionado || diaInteiroBloqueado) return;
    setSalvandoHora(horario);

    try {
      const bloqueioId = bloqueiosDoDia.mapa.get(horario);
      if (bloqueioId) {
        await deleteDoc(doc(db, 'bloqueios_profissional', bloqueioId));
        if (alertasAtivos) {
          await dispararAlertaNotifee(
            'Horário liberado',
            `${diaSelecionado.formatada} às ${horario} voltou a ficar disponível.`
          );
        }
      } else {
        await addDoc(collection(db, 'bloqueios_profissional'), {
          idProfissional: usuarioAtual.uid,
          data: diaSelecionado.iso,
          horario,
          diaInteiro: false,
          motivo: 'Pausa / Indisponível',
          criadoEm: serverTimestamp(),
        });
        if (alertasAtivos) {
          await dispararAlertaNotifee(
            'Horário bloqueado',
            `${diaSelecionado.formatada} às ${horario} foi marcado como bloqueado.`
          );
        }
      }
    } catch (error) {
      console.error('Erro ao alternar bloqueio:', error);
      Alert.alert('Erro', 'Não foi possível atualizar a disponibilidade.');
    } finally {
      setSalvandoHora(null);
    }
  }

  async function alternarAlertas(novoValor) {
    setAlertasAtivos(novoValor);
    if (!usuarioAtual?.uid) return;
    try {
      await updateDoc(doc(db, 'usuarios', usuarioAtual.uid), {
        alertasProfissional: novoValor,
      });
      if (novoValor) {
        await dispararAlertaNotifee(
          'Alertas ativados',
          'Você receberá avisos ao bloquear ou liberar dias e horários na agenda.'
        );
      }
    } catch (error) {
      console.error('Erro ao salvar preferência de alertas:', error);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 96 + tema.espacoExtra, gap: 16 + tema.espacoExtra },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.alertaCard,
            {
              backgroundColor: tema.bgSurface,
              borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
            },
          ]}
        >
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text
              style={[
                styles.alertaTitulo,
                { color: tema.textPrimary, fontSize: tema.fontSize(15) },
              ]}
            >
              Alertas de Agenda e Bloqueios
            </Text>
            <Text
              style={[
                styles.alertaSub,
                { color: tema.textSecondary, fontSize: tema.fontSize(12) },
              ]}
            >
              Notificações locais ao alterar dias e horários
            </Text>
          </View>
          <Switch
            value={alertasAtivos}
            onValueChange={alternarAlertas}
            trackColor={{ false: tema.borderSubtle, true: tema.accentSoft }}
            thumbColor={alertasAtivos ? tema.accent : tema.textMuted}
            accessibilityLabel="Ativar alertas de agenda e bloqueios"
          />
        </View>

        <Text
          accessibilityRole="header"
          style={[
            styles.secaoTitulo,
            { color: tema.accent, fontSize: tema.fontSize(15) },
          ]}
        >
          1. Escolha o Dia
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.diasRow}>
          {dias.map((item) => {
            const ativo = diaSelecionado?.iso === item.iso;
            const temBloqueioDia = bloqueios.some(
              (b) => b.data === item.iso && (b.horario === MARCA_DIA_INTEIRO || b.diaInteiro === true)
            );

            return (
              <TouchableOpacity
                key={item.iso}
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                accessibilityLabel={`${item.diaSemana}, ${item.formatada}${temBloqueioDia ? ', dia bloqueado' : ''}`}
                accessibilityState={{ selected: ativo }}
                style={[
                  styles.diaCard,
                  {
                    minHeight: tema.minTouchHeight + 14,
                    backgroundColor: ativo
                      ? tema.accent
                      : temBloqueioDia
                        ? tema.dangerSoft
                        : tema.bgSurface,
                    borderColor: ativo
                      ? tema.accent
                      : temBloqueioDia
                        ? tema.danger
                        : config.altoContraste
                          ? tema.accentBorder
                          : tema.borderSubtle,
                  },
                ]}
                onPress={() => setDiaSelecionado(item)}
              >
                <Text
                  style={[
                    styles.diaSemana,
                    {
                      color: ativo
                        ? tema.textOnAccent
                        : temBloqueioDia
                          ? tema.danger
                          : tema.textSecondary,
                      fontSize: tema.fontSize(11),
                    },
                  ]}
                >
                  {item.diaSemana}
                </Text>
                <Text
                  style={[
                    styles.diaNumero,
                    {
                      color: ativo
                        ? tema.textOnAccent
                        : temBloqueioDia
                          ? tema.danger
                          : tema.textPrimary,
                      fontSize: tema.fontSize(15),
                    },
                  ]}
                >
                  {item.diaNumero}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel={
            diaInteiroBloqueado
              ? `Liberar dia ${diaSelecionado?.formatada}`
              : `Bloquear dia inteiro ${diaSelecionado?.formatada}`
          }
          accessibilityState={{ disabled: salvandoDia, busy: salvandoDia }}
          disabled={salvandoDia}
          onPress={alternarBloqueioDiaInteiro}
          style={[
            styles.btnDiaInteiro,
            {
              minHeight: tema.minTouchHeight + 8,
              backgroundColor: diaInteiroBloqueado ? tema.dangerSoft : tema.bgSurface,
              borderColor: diaInteiroBloqueado ? tema.danger : tema.accentBorder,
            },
          ]}
        >
          {salvandoDia ? (
            <ActivityIndicator size="small" color={diaInteiroBloqueado ? tema.danger : tema.accent} />
          ) : (
            <>
              <Ionicons
                name={diaInteiroBloqueado ? 'lock-open-outline' : 'calendar-outline'}
                size={20}
                color={diaInteiroBloqueado ? tema.danger : tema.accent}
                accessible={false}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.btnDiaTitulo,
                    {
                      color: diaInteiroBloqueado ? tema.danger : tema.textPrimary,
                      fontSize: tema.fontSize(14),
                    },
                  ]}
                >
                  {diaInteiroBloqueado
                    ? `Dia ${diaSelecionado?.formatada} Bloqueado`
                    : `Bloquear Dia Inteiro (${diaSelecionado?.formatada})`}
                </Text>
                <Text
                  style={[
                    styles.btnDiaSub,
                    {
                      color: diaInteiroBloqueado ? tema.danger : tema.textSecondary,
                      fontSize: tema.fontSize(12),
                    },
                  ]}
                >
                  {diaInteiroBloqueado
                    ? 'Toque para liberar este dia novamente'
                    : 'Marca todo o dia como indisponível na agenda'}
                </Text>
              </View>
            </>
          )}
        </TouchableOpacity>

        <Text
          accessibilityRole="header"
          style={[
            styles.secaoTitulo,
            { color: tema.accent, fontSize: tema.fontSize(15) },
          ]}
        >
          2. Bloquear ou Liberar Horários ({diaSelecionado?.formatada})
        </Text>

        {carregando ? (
          <ActivityIndicator size="large" color={tema.accent} style={{ marginVertical: 20 }} />
        ) : (
          <View style={[styles.gradeHorarios, { gap: 10 + tema.espacoExtra }]}>
            {HORARIOS_DISPONIVEIS.map((horario) => {
              const bloqueado = diaInteiroBloqueado || bloqueiosDoDia.mapa.has(horario);
              const emProcesso = salvandoHora === horario;

              return (
                <TouchableOpacity
                  key={horario}
                  hitSlop={tema.hitSlopPadrao}
                  accessibilityRole="button"
                  accessibilityLabel={`${horario}, ${bloqueado ? 'bloqueado' : 'disponível'}`}
                  accessibilityState={{ disabled: emProcesso || diaInteiroBloqueado, busy: emProcesso }}
                  disabled={emProcesso || diaInteiroBloqueado}
                  onPress={() => alternarBloqueioHorario(horario)}
                  style={[
                    styles.slotHora,
                    {
                      minHeight: tema.minTouchHeight + 10,
                      backgroundColor: bloqueado ? tema.dangerSoft : tema.bgSurface,
                      borderColor: bloqueado
                        ? tema.danger
                        : config.altoContraste
                          ? tema.accentBorder
                          : tema.borderSubtle,
                      opacity: diaInteiroBloqueado ? 0.75 : 1,
                    },
                  ]}
                >
                  {emProcesso ? (
                    <ActivityIndicator size="small" color={bloqueado ? tema.danger : tema.accent} />
                  ) : (
                    <>
                      <View style={styles.slotTopo}>
                        <Ionicons
                          name={bloqueado ? 'lock-closed' : 'checkmark-circle-outline'}
                          size={16}
                          color={bloqueado ? tema.danger : tema.success}
                          accessible={false}
                        />
                        <Text
                          style={[
                            styles.slotHoraTexto,
                            {
                              color: bloqueado ? tema.danger : tema.textPrimary,
                              fontSize: tema.fontSize(15),
                            },
                          ]}
                        >
                          {horario}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.slotEstado,
                          {
                            color: bloqueado ? tema.danger : tema.success,
                            fontSize: tema.fontSize(11),
                          },
                        ]}
                      >
                        {diaInteiroBloqueado
                          ? 'Dia bloqueado'
                          : bloqueado
                            ? 'Bloqueado'
                            : 'Disponível'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  alertaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  alertaTitulo: { fontWeight: 'bold' },
  alertaSub: { marginTop: 2 },
  secaoTitulo: { fontWeight: 'bold' },
  diasRow: { gap: 8, paddingVertical: 2 },
  diaCard: {
    width: 62,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  diaSemana: { fontWeight: '600' },
  diaNumero: { fontWeight: 'bold', marginTop: 2 },
  btnDiaInteiro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  btnDiaTitulo: { fontWeight: 'bold' },
  btnDiaSub: { marginTop: 2 },
  gradeHorarios: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  slotHora: {
    width: '48%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotHoraTexto: { fontWeight: 'bold' },
  slotEstado: { fontWeight: '600', marginTop: 4 },
});