/* Balises @ui-sdk/web utilisées dans le JSX. React 18 passe les attributs tels quels aux éléments
   personnalisés : la classe s'écrit « class », pas « className ». */
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type UiElement<Extra = object> = Omit<DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>, 'className'> & {
  class?: string;
} & Extra;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'ui-dialog': UiElement<{ modal?: 'true' | 'false' | 'trap-focus' }>;
      'ui-dialog-backdrop': UiElement;
      'ui-dialog-content': UiElement;
      'ui-dialog-title': UiElement;
      'ui-dialog-description': UiElement;
      'ui-dialog-close': UiElement;
      'ui-field': UiElement;
      'ui-field-label': UiElement;
      'ui-field-description': UiElement;
      'ui-switch': UiElement<{ name?: string }>;
      'ui-switch-thumb': UiElement;
    }
  }
}

export {};
