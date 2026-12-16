import React from 'react';
import CalendarTab from './CalendarTab';

/** The workspace is its calendar. `request` comes from a tapped notification. */
export default function WorkspaceScreen({ request }) {
  return <CalendarTab request={request} />;
}
