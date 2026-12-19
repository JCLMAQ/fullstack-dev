import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Readable } from 'node:stream';
import { ImagesService, type ImageCreateData } from './images.service';
import { UploadController } from './upload.controller';

function imageFile(filename: string): Express.Multer.File {
  const destination = '/srv/uploads-app/uploads/images';
  return {
    fieldname: 'files',
    originalname: 'photo.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: 1,
    stream: Readable.from([]),
    buffer: Buffer.alloc(1),
    destination,
    filename,
    path: `${destination}/${filename}`,
  };
}

describe('UploadController', () => {
  const createImage = jest.fn(async (data: ImageCreateData) => data);
  let controller: UploadController;

  beforeEach(async () => {
    createImage.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [UploadController],
      providers: [{ provide: ImagesService, useValue: { createImage } }],
    }).compile();
    controller = moduleRef.get(UploadController);
  });

  it('conserve l’ordre et construit les URL indépendamment du dossier parent', async () => {
    const files = [imageFile('a.png'), imageFile('b.png')];
    const result = await controller.uploadMultipleImages(files, {});
    expect(result.data).toMatchObject([
      { storageUrl: '/uploads/images/a.png', storagePath: files[0].path, sequence: 0 },
      { storageUrl: '/uploads/images/b.png', storagePath: files[1].path, sequence: 1 },
    ]);
  });

  it.each(['filename', 'path'])('rejette le lot avant insertion si %s manque', async (key) => {
    const files = [imageFile('a.png'), { ...imageFile('b.png'), [key]: '' }];
    await expect(controller.uploadMultipleImages(files, {})).rejects.toThrow(BadRequestException);
    expect(createImage).not.toHaveBeenCalled();
  });
});
