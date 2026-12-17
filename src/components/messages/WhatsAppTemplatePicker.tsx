import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { messageService } from '../../services/messageService';
import type { WhatsAppTemplate } from '../../utils/whatsappTemplates';
import { colors, radius, spacing } from '../../theme';
import { AppText } from '../ui/AppText';
import { AppButton } from '../ui/AppButton';

interface PickerProps {
  visible: boolean; onSelect: (template: WhatsAppTemplate | null) => void; onClose: () => void;
}

export function WhatsAppTemplatePicker({ visible, onSelect, onClose }: PickerProps) {
  return visible ? <TemplateOptions onSelect={onSelect} onClose={onClose} /> : null;
}

function TemplateOptions({ onSelect, onClose }: Omit<PickerProps, 'visible'>) {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    messageService.getTemplates().then(result => { if (active) setTemplates(result.templates); })
      .catch(error => { if (active) setError(error instanceof Error ? error.message : 'Could not load approved templates.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  const choose = (template: WhatsAppTemplate | null) => { onSelect(template); onClose(); };
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: spacing.xl }}>
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, maxHeight: '85%', gap: spacing.md }}>
        <AppText variant="cardTitle">WhatsApp templates</AppText>
        <AppText variant="caption">Send an approved first message outside the 24-hour window. The recipient must reply before free-text messaging is available.</AppText>
        {loading ? <AppText>Loading approved templates…</AppText> : null}
        {error ? <><AppText accessibilityRole="alert">{error}</AppText><AppButton label="Retry" onPress={() => { setLoading(true); setError(''); setTemplates([]); setRevision(value => value + 1); }} /></> : null}
        <ScrollView>
          <Pressable accessibilityRole="button" onPress={() => choose(null)} style={{ paddingVertical: spacing.md }}>
            <AppText>Free-text reply (within 24 hours)</AppText>
          </Pressable>
          {templates.map(template => <Pressable key={template.key} accessibilityRole="button" onPress={() => choose(template)} style={{ paddingVertical: spacing.md, gap: spacing.sm }}>
            <AppText variant="cardTitle">{template.label}</AppText>
            <AppText variant="caption">{template.body || 'Uses the saved template mapping.'}</AppText>
          </Pressable>)}
          {!loading && !error && !templates.length ? <AppText>No approved templates are configured for this business. Add a template in the web WhatsApp settings.</AppText> : null}
        </ScrollView>
        <AppButton label="Close" onPress={onClose} />
      </View>
    </View>
  </Modal>;
}
