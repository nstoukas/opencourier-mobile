import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { useTranslation } from 'react-i18next';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { Tag } from '@app/components/Tag/Tag';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';

type Props = {
  icon: PhosphorIcon;
  title: string;
  why: string;
  // Something to put right (approximate location), said in place of the reason.
  fix?: string;
  granted: boolean;
  onAllow: () => void;
  testID: string;
};

// Spec 0093 (AC-14): one permission: what it is, why, and Allow; or a green tag once it is allowed.
export const PermissionBlock = ({
  icon,
  title,
  why,
  fix,
  granted,
  onAllow,
  testID,
}: Props) => {
  const { t } = useTranslation();
  return (
    <View style={styles.block} testID={testID}>
      <Icon icon={icon} />
      <View style={styles.words} accessibilityLiveRegion="polite">
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {granted ? (
          <Tag tone="green" text={t('translations:allowed')} />
        ) : (
          <>
            {fix ? (
              <StatusBox
                tone="yellow"
                icon={WarningCircleIcon}
                title={fix}
                announce
              />
            ) : (
              <Text style={pageStyles.body}>{why}</Text>
            )}
            <View style={styles.button}>
              <Button
                type={ButtonType.white}
                title={t('translations:allow')}
                // Two buttons say the same word: a screen reader hears which one this is.
                accessibilityLabel={`${t('translations:allow')}, ${title}`}
                onPress={onAllow}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  block: {
    flexDirection: 'row',
    gap: space['4'],
    paddingTop: space['4'],
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  words: {
    flex: 1,
    gap: space['2'],
  },
  title: {
    ...typeScale.h3,
    color: color.foreground,
  },
  button: {
    alignSelf: 'flex-start',
    paddingTop: space['1'],
    paddingBottom: space['2'],
  },
});
