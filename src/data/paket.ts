// Dibuat oleh scripts/hash-paket.mjs, jangan diubah dengan tangan.
export interface Berkas {
  url: string
  ukuran: number
  sha256: string[]
}
export type NamaPaket = 'suara' | 'foto' | 'terjemah'
export const POTONG = 16777216
export const PAKET: Record<NamaPaket, { folder: string; berkas: Record<string, Berkas> }> = {
  "suara": {
    "folder": "paket-tinyasr-10",
    "berkas": {
      "vad": {
        "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/silero_vad.onnx.gz",
        "ukuran": 1936861,
        "sha256": [
          "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13"
        ]
      },
      "id": {
        "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/id-ms.tzf.gz",
        "ukuran": 31307736,
        "sha256": [
          "76115db2658fa75f64fb4ba033694dfcf583a0e66163965578d105b798151a3a",
          "2446ec588be571a2af7b601135b0d202cea42c6822749796c30be0529c2ae618"
        ]
      },
      "zh": {
        "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/zh.tzf.gz",
        "ukuran": 37248428,
        "sha256": [
          "14e23e603f20933907a14a58722dc3d948055467a1918521a4ae3774dae32d43",
          "09ffa1d7e2a4c7167cfae605e3d6084fc583114ff1b9244e371aeedad038eac6",
          "bdf6f8ff022ac86f101c6747e2fcdc482cb4b4c946bde325eec75e51dd0afb74"
        ]
      },
      "en": {
        "url": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/en-ru-uk.tzf.gz",
        "ukuran": 33400935,
        "sha256": [
          "681e3c94e13dadd6f52631e62d9b8a905e6ad84a5ad1c974092342f163e7ea68",
          "a48cfc34e8d20e790ff46054f3c4959bac13488eb3a5da8971c1d8753f92e09c"
        ]
      }
    }
  },
  "foto": {
    "folder": "paket-ppocr6-small",
    "berkas": {
      "cari": {
        "url": "https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det_onnx/resolve/28fe5895c24fd108c19eb3e8479f4ab385fbfc62/inference.onnx",
        "ukuran": 9880512,
        "sha256": [
          "d73e0058b7a8086bbd57f3d10b8bcd4ff95363f67e06e2762b5e814fe9c9410e"
        ]
      },
      "baca": {
        "url": "https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx/resolve/b8f84f0b80c529de40b4fbb3544b84fa7233a513/inference.onnx",
        "ukuran": 21159378,
        "sha256": [
          "939e2f3fee3d9a33db238df554b3bb87668f219bdff93bf847d5cdc32fe0300a",
          "0fb70f0d3d2d1606586402edc3af72b666901b090707d005b7e46da974e5d89d"
        ]
      }
    }
  },
  "terjemah": {
    "folder": "paket-hymt3-q4ks",
    "berkas": {
      "model": {
        "url": "https://huggingface.co/mradermacher/Hy-MT3-1.8B-i1-GGUF/resolve/cd6e3cb93f4c2d90bcc474d1f2fd95ec2d52c2af/Hy-MT3-1.8B.i1-Q4_K_S.gguf",
        "ukuran": 1083668288,
        "sha256": [
          "39211ae9bf2c40a6f3b23c00719e59eeb13e4c74b6b9be7de5df726d3b6ce62f",
          "9dbc72e0791c2c8a26e2bbd58d66d2aa6ce0f820094814c43235e82ab69a390b",
          "30bf000c7d06251067c2ef9f07dc49729862248a2483284a1c6f05f295477b84",
          "dd5af26ae82cb4fed20f8bce3351d02f721a020eee9ee71070a2519467931a8f",
          "5f174341f3416b145ad8e997462ac38ef87a74f192a97a313e345328f72d1a2b",
          "a15018bcf364d0f7c2b84ffa1aec59891fa56d9726a00da19a6c31766ef3bb04",
          "cefcc46d5b49e7bff65b60cb5b41c88ae619d12058e60bdffc985cb5d4d8e72b",
          "66baf82b2f612e89eb7097de0d9ffa7f8d5e70a889467f4cea71436c84a975cc",
          "1dc868c01f0459e1781c9183c89c350e585ef32f60a94303d2c746acf617d993",
          "09cb2d951b167c9c15f39640f66789c40b9d948f85460d13615f5a1a75790c08",
          "4183832e8f8b13ba87883a871e7c05d467299807fcd62f85d4427ff13d38c0c7",
          "260a6a076e3f31722de92bd3c499896dacf87807aa07026a1a8171c8e57a12ee",
          "1b25a2c2aa3f4092817ee3b7cdad7acef8e38c5f98189c050d8ae073eb22270a",
          "fabd7e838cc534c337b623a67b8e91982d89b62b00d51778b228bcaf7211ed32",
          "1a968b7894dc9c4d4a97bb4f3dfa3fdbffe4e182cd6970eca53f0c3734e857af",
          "b8ec11ea3f74b3991ae5b4060ddcb929dc57b587d34fc2a226f6862cdaa7bad8",
          "644be226e5f5971b5b5f8d03d7827f7aa085ef3697bc22515e0a5ae6193e88f1",
          "1e00cc05f0c9b2635767428030ea8d48ed4533d87f71c5f1496a43cf1992d7a9",
          "3a1ab98649b6a51bc63b6bf9ea56eaf09d66e431c3ed37bf8e4513f762455e15",
          "aebda3e2b7e3eeca6340a1d758474837ed01a9168a4ad7bedc3903d50154032a",
          "b9d70a6a558d283505e1c9bac098817717c30144712df5c1daab765933602c5e",
          "dd18cd6885d775385137a84b69c658b72bab659786f49727a85619d4e422b222",
          "c88cc91b7364975718b8f314950ec279dd55f29213cff32dc24eb53c6437a6c2",
          "1c9b0732d38828b8bc81990f956f238811e141299229b7163699e15443fac4a5",
          "e8ae6ee9ee2d45c3322d06bf737dfae860d934be524750dbe5612382fc65a936",
          "705272d0ebdd9762477cd94e063f32e3539fdf777fcd98f30f238a3da4d53b3a",
          "cb5557b39d21b75e2c85c5c26868ab8c5878696353fb118f449f3988b11d49d3",
          "34e3bdc73a500a39a00de0602d957f4d359583516bfcf47fc55e8653d5238f82",
          "96c8603b3d77b7350d1210fb52a6a954213bf0757be3ab9d80b6eba9deb1df4b",
          "70b1f4804925710d06f4097c3e1293ac8fa03b2bc497c9c5530ec86455566a2d",
          "30dc19c71afea465ebbee8fecbb0468be035681967810be89a486ca9e3eeecfc",
          "78c32864bd003108bea6b32a3464b53ace84fbcd13eab4a1988106288b262197",
          "dca69572c2d2a6a63b7625344133aeef0e9ae22890dd90e09248fa1321279be1",
          "f8d544d414fe7a3840669473e75f55b3f768604547c083cfa3cd3e7978a06c42",
          "662106741ec9c244df5c9d8d2c4d67ad4cae373b18c3d3c513f4bcc80108a826",
          "bf5dcc4e8cbef53720138a7db31d86b89ccca4fc753932ecb6a987193a44cbb6",
          "00a429182b657ea05051c45070c1c9148e1d617145149d4312e999117786f32d",
          "ef3eb8c8e9f228fdca9e98c1ef9853e7534b79840082e0aac12fc286045efc6f",
          "520751d4fc8091c984e0ac31024536400993db597db6d446a2b68b63734aa530",
          "1a888a760baaa503c63038d26ba80837c661de845991aacbf44da3667881704a",
          "a860c9ec140cbe445e9567ea51231ad52c45e9f23d4a9f3ec8460a32753686d9",
          "976350a3ac1c1231c4c8ac9a101f4a791cd85400a39f1a3b5dc76570d87e3795",
          "f96e130f1bd15a2edd91be5215d9e55dae5650e0f1f12aa359afd51a2d63c7c8",
          "ef9a016bfb01421f0abf2bb0e863cecf05776757f052809bf57d2e73fd5113e2",
          "ab8e9ab6ac94732680e5484516ec7996372b7ef575dcd670fa0210ec784a8516",
          "743d97462155c41ee00f9919974f525e17be61d746d8ff023c581eb937254829",
          "752ba4129e5afbbc3437194d6837cb28554ffd3c26256cd058a51f4559b2b0cf",
          "163446bf083fd40ec76a569c6fe2282f58cf2dc92dc1c82ef4ea6919c1d44522",
          "a1d7a45b31b589c589af30004d6d9f084d47bd1c92d2292d3a68c2c6cb0b519e",
          "b8c6f807a1739f3bc2065f6a1c395981df45e2606a2361f064682432631eed89",
          "8942313861079737054950194b9fdea18287a1cfcb7f68f5df9f07dafc8db365",
          "f13d761c140359b53b6431ffab8025426aff7f42600c9393f1104a00a02084ef",
          "f2a63a61a9d5bd2daea9a09b9febf0b1e59f0a6553613593fd412d99e043b1d8",
          "e51414df359fc3631307be09befce4d84f478416091d95a297d8c6039bcd5fa5",
          "46ea86a6b794ff8c456ad346fd3ab82cef7c01a9711783707eef8c0c86f1f56c",
          "b9a16576dac8052cc457a7acfc79f00f53ba7e55bf18d63748c28ea9951a7db7",
          "e70449b0a314e216d36d6a59853aecd43c0c1a028fb7ae9db4608096315d465a",
          "ad8c3d11657b19e351beb9f947128b1cfce2ea11f7519150430b022ff4738198",
          "881387fb394f55009380bfcfee084242f162f8856b534dba2e0249923ef86023",
          "5f6fc7937ccee97c45d2ffc3277c86c85be7dc7bb171bb9b87011fb45269d1bd",
          "9a0223ef8fc0ce58c7537dac9093c7ff95470743303332abae2eaf366b80f4c4",
          "f70528de00833ec07c77cada0b6b98b6f77a9101a0a08184507ff1a820829f1e",
          "d97fc5cfbd65cdf87fab199997ef99e370f804c768e9c43a696dc5d30310f950",
          "f479700f20b29140de3949bcec04fec6236216f93171691942e359dcbff88ad2",
          "a5182ef824bca7c1c614d84b3dc11c8a8b8a0abaf75cdef232cf911b514e339b"
        ]
      }
    }
  }
}
