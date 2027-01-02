import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  untracked,
} from '@angular/core';
import { form } from '@angular/forms/signals';
import { detailNavigation } from '@fe/shared';
import { AppStore } from '@fe/stores';
import { PostStore } from '../store/post-store';
import { postDetailSchema, type PostFormData } from './post-detail.schema';
import { rxResource } from '@angular/core/rxjs-interop';
import { PostDetailApi } from './post-detail-api';

const defaultPostData: PostFormData = {
  id: '',
  numSeq: 0,
  title: '',
  content: '',
  orderPost: null,
  ownerId: '',
  orgId: null,
  isPublic: false,
  published: true,
  createdAt: null,
  updatedAt: null,
};

@Injectable()
export class PostEditor {
  private readonly appStore = inject(AppStore);
  private readonly store = inject(PostStore);
  readonly nav = detailNavigation(
    this.store,
    '/posts',
    () => this.store.posts()[0]?.id,
  );
  private readonly api = inject(PostDetailApi);
  readonly detail = rxResource({
    params: () => this.nav.id() ?? undefined,
    stream: ({ params }) => this.api.detail(params),
  });
  readonly currentPost = computed(() => {
    const id = this.nav.id();
    if (!id) return null;
    return (
      this.store.posts().find((item) => item.id === id) ??
      (this.detail.hasValue() ? this.detail.value() : null)
    );
  });

  private readonly initial = computed<PostFormData>(() => {
    if (this.nav.mode() === 'add') return untracked(() => this.blank());
    const selectedPost = this.currentPost();
    if (!selectedPost) return { ...defaultPostData };
    return {
      id: selectedPost.id,
      numSeq: selectedPost.numSeq,
      title: selectedPost.title ?? '',
      content: selectedPost.content ?? '',
      orderPost: selectedPost.orderPost ?? null,
      ownerId: selectedPost.ownerId ?? '',
      orgId: selectedPost.orgId ?? null,
      isPublic: selectedPost.isPublic ?? false,
      published: selectedPost.published ?? false,
      createdAt: selectedPost.createdAt ?? null,
      updatedAt: selectedPost.updatedAt ?? null,
    };
  });
  private readonly draft = linkedSignal(this.initial);
  readonly postForm = form(this.draft, postDetailSchema(this.nav.mode));

  constructor() {
    // Reset field status on record changes, keeping edits made after a mode switch.
    effect(() => {
      const initial = this.initial();
      untracked(() => {
        if (initial.id) this.store.initNavButton(initial.id);
        this.postForm().reset(this.draft());
      });
    });
  }

  private blank() {
    return {
      ...defaultPostData,
      ownerId: this.appStore.user()?.id ?? '',
      orgId: this.appStore.orgId()?.[0] ?? null,
    };
  }
  add() {
    this.nav.setMode('add');
    this.postForm().reset(this.blank());
  }
  restore() {
    this.postForm().reset({ ...this.initial() });
  }
  reset() {
    this.postForm().reset({ ...defaultPostData });
    this.postForm().focusBoundControl();
  }
  duplicate(): void {
    const source = this.postForm().value();
    const ownerId = source.ownerId || this.appStore.user()?.id || '';
    const orgId = source.orgId ?? this.appStore.orgId()?.[0] ?? null;

    this.nav.setMode('add');
    this.postForm().reset({
      ...defaultPostData,
      title: source.title ?? '',
      content: source.content ?? '',
      orderPost: source.orderPost ?? null,
      ownerId,
      orgId,
      isPublic: !!source.isPublic,
      published: !!source.published,
    });
  }
}
