import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function TelaClientes() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();
  const [clientes, setClientes] = useState([]);
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'usuarios'),
      (snapshot) => {
        const lista = [];
        snapshot.forEach((docSnap) => {
          const dados = docSnap.data();
          const nivel = String(dados.nivelAcesso || 'cliente').toLowerCase();
          if (nivel === 'cliente') {
            lista.push({ id: docSnap.id, ...dados });
          }
        });
        lista.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
        setClientes(lista);
        setCarregando(false);
      },
      (error) => {
        console.error('Erro ao buscar clientes:', error);
        setCarregando(false);
      }
    );

    return () => unsubscribe();
  }, []);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  const clientesFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return clientes;
    return clientes.filter((c) => {
      const nomeMatch = String(c.nome || '').toLowerCase().includes(termo);
      const emailMatch = String(c.email || '').toLowerCase().includes(termo);
      const telMatch = String(c.telefone || '').toLowerCase().includes(termo);
      return nomeMatch || emailMatch || telMatch;
    });
  }, [busca, clientes]);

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

        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text
            accessibilityRole="header"
            style={[
              styles.tituloTopo,
              { color: tema.textPrimary, fontSize: tema.fontSize(20) },
            ]}
          >
            Contatos de Clientes
          </Text>
          {!config.modoCalmo && (
            <Text style={[styles.subtituloTopo, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
              Lista de clientes registrados na plataforma
            </Text>
          )}
        </View>
      </View>

      <View
        style={[
          styles.buscaBox,
          {
            backgroundColor: tema.bgSurface,
            borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
            minHeight: tema.minTouchHeight,
          },
        ]}
      >
        <Ionicons name="search" size={18} color={tema.textMuted} style={{ marginRight: 10 }} accessible={false} />
        <TextInput
          accessibilityLabel="Buscar cliente por nome, e-mail ou telefone"
          style={[styles.buscaInput, { color: tema.textPrimary, fontSize: tema.fontSize(15) }]}
          placeholder="Buscar cliente..."
          placeholderTextColor={tema.textMuted}
          value={busca}
          onChangeText={setBusca}
        />
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={clientesFiltrados}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 88 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Nenhuma cliente encontrada.
            </Text>
          }
          renderItem={({ item }) => {
            const nomeCliente = item.nome || 'Cliente';
            const inicial = nomeCliente.charAt(0).toUpperCase();
            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tema.bgSurface,
                    borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  },
                ]}
              >
                <View style={[styles.avatar, { backgroundColor: tema.accent }]}>
                  <Text style={{ color: tema.textOnAccent, fontWeight: 'bold', fontSize: tema.fontSize(18) }}>
                    {inicial}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.nomeTexto, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}>
                    {nomeCliente}
                  </Text>
                  {Boolean(item.email) && (
                    <Text style={[styles.infoTexto, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
                      {item.email}
                    </Text>
                  )}
                  {Boolean(item.telefone) && (
                    <View style={styles.telRow}>
                      <Ionicons name="call-outline" size={13} color={tema.accent} accessible={false} />
                      <Text style={[styles.telTexto, { color: tema.accent, fontSize: tema.fontSize(12) }]}>
                        {item.telefone}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', marginVertical: 15 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  tituloTopo: { fontWeight: 'bold', letterSpacing: 0.4 },
  subtituloTopo: { marginTop: 2 },
  buscaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  buscaInput: { flex: 1 },
  lista: {},
  vazioTexto: { textAlign: 'center', marginTop: 36 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  nomeTexto: { fontWeight: 'bold' },
  infoTexto: { marginTop: 2 },
  telRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  telTexto: { fontWeight: '600' },
});