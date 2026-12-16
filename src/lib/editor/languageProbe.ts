// Multilingual Whisper predicts a language token immediately after start-of-transcript.
// Passing only that token avoids the pipeline's default English prefix.
export async function languageProbe(pipe:any,audio:Float32Array):Promise<'es'|'en'>{
  const {input_features}=await pipe.processor(audio);
  const config=pipe.model.generation_config;
  const vocab=config.lang_to_id;
  const tokens=await pipe.model.generate({
    inputs:input_features,decoder_input_ids:[config.decoder_start_token_id],
    max_new_tokens:1,return_timestamps:false,forced_decoder_ids:null,
    suppress_tokens:[],begin_suppress_tokens:null,do_sample:false
  });
  const token=Number(tokens.data.at(-1));
  if(token===vocab['<|es|>'])return 'es';
  if(token===vocab['<|en|>'])return 'en';
  throw new Error('No se reconoció español o inglés. Elegí el idioma en Subtítulos automáticos.');
}
