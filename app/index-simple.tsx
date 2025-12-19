import { View, Text, StyleSheet } from 'react-native';

export default function SimpleDashboard() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Salem2 App</Text>
      <Text style={styles.subtitle}>If you see this, the app is working!</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    padding: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 16,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
  },
});

