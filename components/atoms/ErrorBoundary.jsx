import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

/**
 * Catch render crashes so store builds don't die on a blank screen.
 * Async errors still need Sentry / global handlers separately.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message ? String(error.message) : 'Something went wrong',
    };
  }

  componentDidCatch(error, info) {
    if (__DEV__) {
      console.error('[ErrorBoundary]', error, info?.componentStack);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.wrap}>
          <Text style={styles.title}>So7baFit</Text>
          <Text style={styles.body}>
            The app hit an unexpected error. You can try again — if it keeps happening, restart the app.
          </Text>
          {__DEV__ ? <Text style={styles.dev}>{this.state.message}</Text> : null}
          <TouchableOpacity onPress={this.handleRetry} style={styles.btn} accessibilityRole="button">
            <Text style={styles.btnText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#F7F9FC',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 10,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 18,
  },
  dev: {
    fontSize: 12,
    color: '#b91c1c',
    textAlign: 'center',
    marginBottom: 14,
  },
  btn: {
    backgroundColor: '#2F55D4',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  btnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
});
