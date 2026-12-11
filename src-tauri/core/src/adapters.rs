//! Contrat local des futurs adaptateurs. Aucun fournisseur ni outil IA n’est enregistré.

use std::{future::Future, pin::Pin};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    User,
    Assistant,
}

pub struct Message {
    pub role: Role,
    pub text: String,
}

pub struct ConversationRequest<'a> {
    pub messages: &'a [Message],
}

pub struct ConversationResponse {
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AdapterError {
    Unavailable,
    Configuration,
    Cancelled,
    Failed,
}

pub type AdapterFuture<'a> =
    Pin<Box<dyn Future<Output = Result<ConversationResponse, AdapterError>> + Send + 'a>>;

pub trait AiAdapter: Send + Sync {
    fn id(&self) -> &str;
    fn complete<'a>(&'a self, request: ConversationRequest<'a>) -> AdapterFuture<'a>;
}
