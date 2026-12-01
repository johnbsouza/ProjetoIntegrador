import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { useAcessibilidade } from '../context/AcessibilidadeContext';

export function BotaoMenuTresTracos() {
  const navigation = useNavigation();
  const { tema } = useAcessibilidade();

  function abrirMenu() {
    if (typeof navigation?.openDrawer === 'function') {
      navigation.openDrawer();
      return;
    }
    const parent = navigation?.getParent?.();
    if (typeof parent?.openDrawer === 'function') {
      parent.openDrawer();
    } else if (typeof navigation?.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  return (
    <TouchableOpacity
      onPress={abrirMenu}
      hitSlop={tema.hitSlopPadrao}
      accessibilityRole="button"
      accessibilityLabel="Abrir menu lateral"
      style={[
        styles.botao,
        {
          minWidth: tema.minTouchHeight,
          minHeight: tema.minTouchHeight,
        },
      ]}
    >
      <Ionicons name="menu" size={26} color={tema.accent} accessible={false} />
    </TouchableOpacity>
  );
}

export function obterOpcoesHeaderDrawer(tema) {
  return {
    headerShown: true,
    headerTitleAlign: 'center',
    headerStyle: {
      backgroundColor: tema.bgSurface,
      elevation: 0,
      shadowOpacity: 0,
      borderBottomWidth: 1,
      borderBottomColor: tema.borderSubtle,
    },
    headerTintColor: tema.textPrimary,
    headerTitleStyle: {
      color: tema.textPrimary,
      fontWeight: 'bold',
      fontSize: tema.fontSize(17),
    },
    headerLeft: () => <BotaoMenuTresTracos />,
  };
}

const styles = StyleSheet.create({
  botao: {
    marginLeft: 10,
    backgroundColor: 'transparent',
    borderWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
});