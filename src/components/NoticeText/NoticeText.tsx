import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { color, space, typeScale } from '@app/styles/theme';
import { readNotice, type Inline } from './noticeBlocks';

// The words of one paragraph, heading or bullet: bold as bold, a link as a link that opens outside the app.
const Inlines = ({ inlines }: { inlines: Inline[] }) => (
  <>
    {inlines.map((inline, index) =>
      inline.kind === 'bold' ? (
        <Text key={index} style={styles.bold}>
          {inline.text}
        </Text>
      ) : inline.kind === 'link' ? (
        <Text
          key={index}
          style={styles.link}
          accessibilityRole="link"
          onPress={() => Linking.openURL(inline.href).catch(() => undefined)}>
          {inline.text}
        </Text>
      ) : (
        <Text key={index}>{inline.text}</Text>
      ),
    )}
  </>
);

// Spec 0078 (the Decision): a privacy notice drawn from its Markdown with the app's own text styles, since the app has
// no Markdown package (noticeBlocks.ts reads it).
export const NoticeText = ({ markdown }: { markdown: string }) => (
  <View>
    {readNotice(markdown).map((block, index) => {
      if (block.kind === 'heading') {
        const style =
          block.level === 1
            ? styles.h1
            : block.level === 2
            ? styles.h2
            : styles.h3;
        return (
          <Text key={index} style={style} accessibilityRole="header">
            <Inlines inlines={block.inlines} />
          </Text>
        );
      }
      if (block.kind === 'list') {
        return (
          <View key={index} style={styles.list}>
            {block.items.map((item, itemIndex) => (
              <View key={itemIndex} style={styles.item}>
                <Text
                  style={styles.body}
                  accessibilityElementsHidden
                  importantForAccessibility="no">
                  {'•'}
                </Text>
                <Text style={[styles.body, styles.itemText]}>
                  <Inlines inlines={item} />
                </Text>
              </View>
            ))}
          </View>
        );
      }
      return (
        <Text key={index} style={[styles.body, styles.paragraph]}>
          <Inlines inlines={block.inlines} />
        </Text>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  h1: { ...typeScale.h2, color: color.foreground, marginBottom: space['4'] },
  h2: {
    ...typeScale.h3,
    color: color.foreground,
    marginTop: space['4'],
    marginBottom: space['2'],
  },
  h3: {
    ...typeScale.h4,
    color: color.foreground,
    marginTop: space['2'],
    marginBottom: space['2'],
  },
  body: { ...typeScale.body, color: color.foreground },
  paragraph: { marginBottom: space['3'] },
  list: { marginBottom: space['3'] },
  item: { flexDirection: 'row', marginBottom: space['2'] },
  itemText: { flex: 1, marginLeft: space['2'] },
  bold: { fontWeight: '700' },
  link: { color: color.foreground, textDecorationLine: 'underline' },
});
