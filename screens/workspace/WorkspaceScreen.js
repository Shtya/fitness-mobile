import React from 'react';
import { View } from 'react-native';

import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE } from '../../helpers/NeuRaised';

import CalendarTab from './CalendarTab';

/**
 * Workspace is calendar-only (tasks/boards tabs removed).
 * `initialTab` is accepted for navigation compatibility but ignored.
 * Top safe-area + StatusBar are owned by AppNavigator.
 */
export default function WorkspaceScreen({ initialTab: _initialTab = 'calendar' }) {
  const { isRTL } = useTranslation();

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <CalendarTab isRTL={isRTL} />
    </View>
  );
}
