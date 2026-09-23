import React from 'react';
import { View, Text, TouchableOpacity, TextInput } from 'react-native';
import { Plus, Search, X, MoreVertical } from 'lucide-react-native';
import { getFont } from '../../helpers/theme';
import { WA, waStyles } from './waTheme';

/**
 * WhatsApp-style mobile header: large title on one side, a green "new chat"
 * action on the other, with an optional search bar underneath.
 */
export default function WaHeader({
  title,
  isRTL,
  onNewChat,
  showNewChat = false,
  onMore,
  searchValue,
  onSearchChange,
  showSearch = false,
  searchPlaceholder,
}) {
  const fontBold = getFont('bold', isRTL);
  const fontRegular = getFont('regular', isRTL);
  const [searchOpen, setSearchOpen] = React.useState(false);

  return (
    <View style={waStyles.header}>
      <View style={[waStyles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text style={[waStyles.headerTitle, { fontFamily: fontBold }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={[waStyles.headerActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {showSearch && (
            <TouchableOpacity
              style={waStyles.iconButton}
              onPress={() => setSearchOpen(prev => !prev)}
              hitSlop={8}>
              {searchOpen ? <X size={22} color={WA.text} /> : <Search size={22} color={WA.text} />}
            </TouchableOpacity>
          )}
          {onMore && (
            <TouchableOpacity style={waStyles.iconButton} onPress={onMore} hitSlop={8}>
              <MoreVertical size={22} color={WA.text} />
            </TouchableOpacity>
          )}
          {showNewChat && (
            <TouchableOpacity style={waStyles.newChatButton} onPress={onNewChat} hitSlop={8}>
              <Plus size={22} color='#fff' strokeWidth={2.5} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {showSearch && searchOpen && (
        <View style={[waStyles.searchBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Search size={16} color={WA.secondary} />
          <TextInput
            style={[waStyles.searchInput, { fontFamily: fontRegular, textAlign: isRTL ? 'right' : 'left' }]}
            value={searchValue}
            onChangeText={onSearchChange}
            placeholder={searchPlaceholder}
            placeholderTextColor={WA.secondary}
          />
          {!!searchValue && (
            <TouchableOpacity onPress={() => onSearchChange?.('')} hitSlop={8}>
              <X size={16} color={WA.secondary} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}
