import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet } from 'react-native';

interface FundoGradienteProps {
  children: React.ReactNode;
}

export function FundoGradiente({ children }: FundoGradienteProps) {
  return (
    <LinearGradient
      colors={['#253B9A', '#3D248A', '#4C1B7B']}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={styles.container}
    >
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
