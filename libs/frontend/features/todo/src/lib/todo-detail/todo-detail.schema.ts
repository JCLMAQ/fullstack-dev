import { apply, disabled, schema } from '@angular/forms/signals';
import {
  baseTextSchema,
  baseTextSchemRequired,
} from '@fe/signalform-utilities';
import type { TodoState } from '@db/prisma';

export type TodoFormData = {
  id: string;
  numSeq: number;
  title: string;
  content: string;
  todoState: TodoState;
  orderTodo: number;
  ownerId: string;
  orgId: string | null;
  isPublic: boolean;
  published: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
};

export function todoDetailSchema(mode: () => 'view' | 'edit' | 'add') {
  return schema<TodoFormData>((path) => {
    apply(path.title, baseTextSchemRequired);
    apply(path.content, baseTextSchema);

    const disableInView = () => mode() === 'view';
    disabled(path.title, disableInView);
    disabled(path.content, disableInView);
    disabled(path.todoState, disableInView);
    disabled(path.orderTodo, disableInView);
    disabled(path.orgId, disableInView);
    disabled(path.isPublic, disableInView);
    disabled(path.published, disableInView);
  });
}
