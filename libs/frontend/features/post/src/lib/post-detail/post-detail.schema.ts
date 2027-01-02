import { apply, disabled, schema } from '@angular/forms/signals';
import {
  baseTextSchema,
  baseTextSchemRequired,
} from '@fe/signalform-utilities';

export type PostFormData = {
  id: string;
  numSeq: number;
  title: string;
  content: string;
  orderPost: number | null;
  ownerId: string;
  orgId: string | null;
  isPublic: boolean;
  published: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
};

export function postDetailSchema(mode: () => 'view' | 'edit' | 'add') {
  return schema<PostFormData>((path) => {
    apply(path.title, baseTextSchemRequired);
    apply(path.content, baseTextSchema);

    const disableInView = () => mode() === 'view';
    disabled(path.title, disableInView);
    disabled(path.content, disableInView);
    disabled(path.orderPost, disableInView);
    disabled(path.orgId, disableInView);
    disabled(path.isPublic, disableInView);
    disabled(path.published, disableInView);
  });
}
