import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { Image } from '@db/prisma';
import { ImageService } from '@fe/image-mgt';
import { AppStore } from '@fe/stores';
import { jest } from '@jest/globals';
import { provideTranslateService } from '@ngx-translate/core';
import { Carousel, ICarouselConfig } from './carousel';

describe('Carousel', () => {
  let component: Carousel;
  let fixture: ComponentFixture<Carousel>;
  const imageService = {
    getImages: jest.fn<ImageService['getImages']>(),
    getImagesByTags: jest.fn<ImageService['getImagesByTags']>(),
    getFullImageUrl: jest.fn((image: Image) => image.storageUrl ?? ''),
  };

  const mockImages: Image[] = [
    {
      id: '1',
      numSeq: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      published: true,
      isPublic: true,
      isDeleted: 0,
      isDeletedDT: null,
      filename: 'image1.jpg',
      originalName: 'Image 1',
      mimeType: 'image/jpeg',
      fileSize: 1024,
      width: 1920,
      height: 1080,
      storageType: 'local',
      storagePath: '/uploads/image1.jpg',
      storageUrl: 'http://localhost:3000/uploads/image1.jpg',
      bucketName: null,
      isProcessed: true,
      thumbnailUrl: 'http://localhost:3000/uploads/thumbnails/image1.jpg',
      variants: null,
      tags: ['nature', 'landscape'],
      altText: 'Beautiful landscape',
      description: 'A stunning natural landscape',
      uploadedById: 'user1',
      associatedId: null,
      associationType: null,
      sequence: 0,
      orgId: null,
      postId: null,
      profileUserId: null,
      storyId: null,
    },
    {
      id: '2',
      numSeq: 2,
      createdAt: new Date(),
      updatedAt: new Date(),
      published: true,
      isPublic: true,
      isDeleted: 0,
      isDeletedDT: null,
      filename: 'image2.jpg',
      originalName: 'Image 2',
      mimeType: 'image/jpeg',
      fileSize: 2048,
      width: 1920,
      height: 1080,
      storageType: 'local',
      storagePath: '/uploads/image2.jpg',
      storageUrl: 'http://localhost:3000/uploads/image2.jpg',
      bucketName: null,
      isProcessed: true,
      thumbnailUrl: 'http://localhost:3000/uploads/thumbnails/image2.jpg',
      variants: null,
      tags: ['city'],
      altText: 'City skyline',
      description: 'Urban cityscape at night',
      uploadedById: 'user1',
      associatedId: null,
      associationType: null,
      sequence: 1,
      orgId: null,
      postId: null,
      profileUserId: null,
      storyId: null,
    },
  ];

  beforeEach(async () => {
    imageService.getImages.mockReset().mockResolvedValue(mockImages);
    imageService.getImagesByTags.mockReset().mockResolvedValue(mockImages);

    await TestBed.configureTestingModule({
      imports: [Carousel],
      providers: [
        provideTranslateService(),
        { provide: ImageService, useValue: imageService },
        { provide: AppStore, useValue: { user: signal(null), authToken: signal(null) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Carousel);
    component = fixture.componentInstance;
  });

  async function render() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load images on initialization', async () => {
    await render();
    expect(imageService.getImages).toHaveBeenCalled();
    expect(component.images().length).toBe(2);
  });

  it('should show loading spinner while loading', async () => {
    let finishLoading!: (images: Image[]) => void;
    const pending = new Promise<Image[]>((resolve) => {
      finishLoading = resolve;
    });
    imageService.getImages.mockReturnValue(pending);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.carousel-loading')).not.toBeNull();

    finishLoading(mockImages);
    await render();
    expect(fixture.nativeElement.querySelector('.carousel-loading')).toBeNull();
  });

  it('should show error message on load failure', async () => {
    imageService.getImages.mockImplementation(async () => {
      throw new Error('Load failed');
    });
    await render();

    expect(fixture.nativeElement.querySelector('.carousel-error')?.textContent)
      .toContain('Load failed');
  });

  it('should show empty state when no images', async () => {
    imageService.getImages.mockResolvedValue([]);
    await render();

    expect(fixture.nativeElement.querySelector('.carousel-empty')).not.toBeNull();
  });

  it('should navigate to next slide', async () => {
    await render();
    expect(component.currentIndex()).toBe(0);

    component.nextSlide();
    expect(component.currentIndex()).toBe(1);
  });

  it('should navigate to previous slide', async () => {
    await render();
    component.currentIndex.set(1);

    component.previousSlide();
    expect(component.currentIndex()).toBe(0);
  });

  it('should loop to first slide when at end with loop enabled', async () => {
    fixture.componentRef.setInput('config', { loop: true } as ICarouselConfig);
    await render();

    component.currentIndex.set(1);
    component.nextSlide();
    expect(component.currentIndex()).toBe(0);
  });

  it('should not advance beyond last slide when loop disabled', async () => {
    fixture.componentRef.setInput('config', { loop: false } as ICarouselConfig);
    await render();

    component.currentIndex.set(1);
    component.nextSlide();
    expect(component.currentIndex()).toBe(1);
  });

  it('should go to specific slide', async () => {
    await render();

    component.goToSlide(1);
    expect(component.currentIndex()).toBe(1);
  });

  it('should emit slideChange event', async () => {
    await render();
    jest.spyOn(component.slideChange, 'emit');

    component.goToSlide(1);
    expect(component.slideChange.emit).toHaveBeenCalledWith(1);
  });

  it('should emit imageClick event', async () => {
    await render();
    jest.spyOn(component.imageClick, 'emit');

    const image = mockImages[0];
    component.onImageClick(image);
    expect(component.imageClick.emit).toHaveBeenCalledWith(image);
  });

  it('should toggle autoplay', async () => {
    await render();
    expect(component.isPlaying()).toBe(false);

    component.toggleAutoPlay();
    expect(component.isPlaying()).toBe(true);

    component.toggleAutoPlay();
    expect(component.isPlaying()).toBe(false);
  });

  it('should get correct image URL', () => {
    const image = mockImages[0];
    const url = component.getImageUrl(image);
    expect(url).toBe('http://localhost:3000/uploads/image1.jpg');
  });

  it('should get correct image alt text', () => {
    const image = mockImages[0];
    const alt = component.getImageAlt(image);
    expect(alt).toBe('Beautiful landscape');
  });

  it('should return current image correctly', async () => {
    await render();
    const current = component.currentImage();
    expect(current).toEqual(mockImages[0]);
  });

  it('should check if has images', async () => {
    await render();
    expect(component.hasImages()).toBe(true);

    imageService.getImages.mockResolvedValue([]);
    component.refresh();
    await render();
    expect(component.hasImages()).toBe(false);
  });

  it('should check if has previous slide', async () => {
    fixture.componentRef.setInput('config', { loop: false } as ICarouselConfig);
    await render();

    component.currentIndex.set(0);
    expect(component.hasPrevious()).toBe(false);

    component.currentIndex.set(1);
    expect(component.hasPrevious()).toBe(true);
  });

  it('should check if has next slide', async () => {
    fixture.componentRef.setInput('config', { loop: false } as ICarouselConfig);
    await render();

    component.currentIndex.set(0);
    expect(component.hasNext()).toBe(true);

    component.currentIndex.set(1);
    expect(component.hasNext()).toBe(false);
  });

  it('should refresh images', async () => {
    await render();
    imageService.getImages.mockClear();

    component.refresh();
    await render();
    expect(imageService.getImages).toHaveBeenCalled();
  });

  it('should load images by tags when tags are provided', async () => {
    fixture.componentRef.setInput('tags', ['nature']);
    await render();

    expect(imageService.getImagesByTags).toHaveBeenCalledWith(
      ['nature'],
      expect.objectContaining({ isPublic: true })
    );
  });

  it('should apply filter params', async () => {
    const customParams = { orderBy: 'createdAt' };
    fixture.componentRef.setInput('config', { maxImages: 5 });
    fixture.componentRef.setInput('filterParams', customParams);
    await render();

    expect(imageService.getImages).toHaveBeenCalledWith(
      expect.objectContaining({ ...customParams, take: 5, isPublic: true })
    );
  });

  it('resets the current slide when a refresh shortens the list', async () => {
    await render();
    component.goToSlide(1);
    imageService.getImages.mockResolvedValue([mockImages[0]]);
    component.refresh();
    await render();
    expect(component.currentIndex()).toBe(0);
    expect(component.currentImage()?.id).toBe('1');
  });

  it('keeps autoplay paused when manually navigating', async () => {
    fixture.componentRef.setInput('config', {autoPlay: true, loop: true});
    await render();
    expect(component.isPlaying()).toBe(true);
    component.toggleAutoPlay();
    component.nextSlide();
    await render();
    expect(component.currentIndex()).toBe(1);
    expect(component.isPlaying()).toBe(false);
  });
});
