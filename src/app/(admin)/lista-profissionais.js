import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function ListaProfissionaisScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();
  const [profissionais, setProfissionais] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'usuarios'),
      (snapshot) => {
        const lista = [];
        snapshot.forEach((docSnap) => {
          const dados = docSnap.data();
          if (dados.nivelAcesso === 'profissional') {
            lista.push({ id: docSnap.id, ...dados });
          }
        });
        setProfissionais(lista);
        setCarregando(false);
      },
      (error) => {
        console.error('Erro ao carregar profissionais:', error);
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
          Lista de Profissionais
        </Text>
        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Cadastrar nova profissional"
          style={[
            styles.addButton,
            {
              minWidth: tema.minTouchHeight,
              minHeight: tema.minTouchHeight,
              backgroundColor: tema.accent,
            },
          ]}
          onPress={() => router.push('/(admin)/novo-profissional')}
        >
          <Ionicons name="add" size={22} color={tema.textOnAccent} accessible={false} />
        </TouchableOpacity>
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={profissionais}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 88 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Nenhuma profissional cadastrada.
            </Text>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: tema.bgSurface,
                  borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}>
                  {item.nome || 'Profissional'}
                </Text>
                <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(12), marginTop: 2 }}>
                  {item.email || ''}
                </Text>
                <Text style={{ color: tema.accent, fontSize: tema.fontSize(12), fontWeight: '600', marginTop: 4 }}>
                  Comissão: {item.comissaoPorcentagem ?? 50}%
                </Text>
              </View>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                accessibilityLabel={`Editar ${item.nome || 'profissional'}`}
                style={[
                  styles.btnEditar,
                  {
                    backgroundColor: tema.bgElevated,
                    borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                    minWidth: tema.minTouchHeight,
                    minHeight: tema.minTouchHeight,
                  },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/(admin)/editar-profissional',
                    params: { id: item.id },
                  })
                }
              >
                <Ionicons name="create-outline" size={18} color={tema.accent} accessible={false} />
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 15 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  addButton: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  tituloTopo: { fontWeight: 'bold', letterSpacing: 0.4, flex: 1, marginLeft: 12 },
  lista: {},
  vazioTexto: { textAlign: 'center', marginTop: 36 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1 },
  cardTitulo: { fontWeight: 'bold' },
  btnEditar: { borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});